import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as DocumentPicker from "expo-document-picker";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import { StatusBar } from "expo-status-bar";
import { WebView } from "react-native-webview";

const API_URL = process.env.EXPO_PUBLIC_API_URL || Constants.expoConfig?.extra?.apiUrl || "http://localhost:5000/api";
const TOKEN_KEY = "premium-pharmacy-access-token";
const REFRESH_TOKEN_KEY = "premium-pharmacy-refresh-token";
const PUSH_TOKEN_KEY = "premium-pharmacy-fcm-token";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true
  })
});

export default function App() {
  const [screen, setScreen] = useState("shop");
  const [products, setProducts] = useState([]);
  const [branches, setBranches] = useState([]);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [selectedVariantId, setSelectedVariantId] = useState("");
  const [cart, setCart] = useState([]);
  const [user, setUser] = useState(null);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [accessToken, setAccessToken] = useState("");
  const [message, setMessage] = useState("");
  const [turnstileEnabled, setTurnstileEnabled] = useState(false);

  const callApi = useCallback(async (path, options = {}, retried = false) => {
    const headers = { Accept: "application/json", ...(options.headers || {}) };
    const bodyIsFormData = typeof FormData !== "undefined" && options.body instanceof FormData;
    if (options.body && !bodyIsFormData) headers["Content-Type"] = "application/json";
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
    const response = await fetch(`${API_URL}${path}`, { ...options, headers });
    const payload = await response.json().catch(() => ({}));
    if (response.status === 401 && !retried && !path.startsWith("/auth/")) {
      const storedRefresh = await SecureStore.getItemAsync(REFRESH_TOKEN_KEY).catch(() => "");
      if (storedRefresh) {
        const refRes = await fetch(`${API_URL}/auth/refresh`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ refreshToken: storedRefresh })
        }).catch(() => null);
        const refPayload = refRes ? await refRes.json().catch(() => ({})) : {};
        const nextToken = refPayload?.data?.token || refPayload?.token;
        if (refRes?.ok && nextToken) {
          await SecureStore.setItemAsync(TOKEN_KEY, nextToken);
          setAccessToken(nextToken);
          return callApi(path, {
            ...options,
            headers: { ...(options.headers || {}), Authorization: `Bearer ${nextToken}` }
          }, true);
        }
      }
    }
    if (!response.ok) {
      const error = new Error(payload.message || `Request failed with ${response.status}`);
      error.status = response.status;
      throw error;
    }
    return payload.data ?? payload;
  }, [accessToken]);

  const loadPublicData = useCallback(async () => {
    const [catalogue, branchList, turnstileConfig] = await Promise.all([
      callApi("/products?limit=40"),
      callApi("/branches"),
      callApi("/mobile/turnstile/config")
    ]);
    setProducts(catalogue.docs || []);
    setBranches(Array.isArray(branchList) ? branchList : []);
    setTurnstileEnabled(Boolean(turnstileConfig.enabled));
  }, [callApi]);

  const loadAccountData = useCallback(async () => {
    if (!accessToken) {
      setUser(null);
      setOrders([]);
      return;
    }
    try {
      const [profile, orderPage] = await Promise.all([
        callApi("/customer/profile"),
        callApi("/orders?limit=30")
      ]);
      setUser(profile);
      setOrders(orderPage.docs || []);
    } catch (error) {
      if (error?.status === 401 || error?.status === 403) {
        await Promise.all([
          SecureStore.deleteItemAsync(TOKEN_KEY),
          SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY)
        ]);
        setAccessToken("");
        setUser(null);
        setOrders([]);
      } else {
        setMessage(error?.message || "Unable to refresh account data.");
      }
    }
  }, [accessToken, callApi]);

  useEffect(() => {
    SecureStore.getItemAsync(TOKEN_KEY).then((stored) => setAccessToken(stored || ""));
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([loadPublicData(), loadAccountData()])
      .catch((error) => active && setMessage(error.message || "The pharmacy API is unavailable."))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [loadAccountData, loadPublicData]);

  useEffect(() => {
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      const link = response.notification.request.content.data?.link || "";
      if (String(link).includes("/orders")) setScreen("orders");
    });
    return () => subscription.remove();
  }, []);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    setMessage("");
    try {
      await Promise.all([loadPublicData(), loadAccountData()]);
    } catch (error) {
      setMessage(error.message || "Refresh failed.");
    } finally {
      setRefreshing(false);
    }
  }, [loadAccountData, loadPublicData]);

  function openProduct(product) {
    setSelectedProduct(product);
    setSelectedVariantId(product.variants?.[0]?._id || "");
    setScreen("product");
  }

  function addToCart(product, variant) {
    const selected = variant || product.variants?.[0];
    const cartKey = `${product._id}:${selected?._id || "base"}`;
    setCart((items) => {
      const exists = items.find((item) => item.cartKey === cartKey);
      if (exists) return items.map((item) => item.cartKey === cartKey ? { ...item, quantity: Math.min(100, item.quantity + 1) } : item);
      return [...items, {
        cartKey,
        _id: product._id,
        name: product.name,
        price: selected?.price ?? product.price,
        quantity: 1,
        selectedVariant: selected
      }];
    });
    setMessage(`${product.name} added to cart.`);
  }

  function updateCartQuantity(cartKey, delta) {
    setCart((items) => items
      .map((item) => item.cartKey === cartKey ? { ...item, quantity: item.quantity + delta } : item)
      .filter((item) => item.quantity > 0));
  }

  async function completeLogin(nextToken, nextUser, nextRefreshToken) {
    await SecureStore.setItemAsync(TOKEN_KEY, nextToken);
    if (nextRefreshToken) await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, nextRefreshToken);
    setAccessToken(nextToken);
    setUser(nextUser);
    setScreen("account");
    setMessage("Signed in securely.");
  }

  async function logout() {
    const nativeToken = await SecureStore.getItemAsync(PUSH_TOKEN_KEY);
    if (nativeToken) {
      await callApi("/customer/push/native/unsubscribe", {
        method: "POST",
        body: JSON.stringify({ token: nativeToken })
      }).catch(() => {});
    }
    await Promise.all([
      SecureStore.deleteItemAsync(TOKEN_KEY),
      SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY),
      SecureStore.deleteItemAsync(PUSH_TOKEN_KEY)
    ]);
    setAccessToken("");
    setUser(null);
    setOrders([]);
    setMessage("Signed out.");
  }

  async function enableNativePush() {
    if (!accessToken) return setMessage("Sign in before enabling notifications.");
    if (Platform.OS !== "android") return setMessage("FCM registration is available in the Android build.");
    if (!Device.isDevice) return setMessage("Use a physical Android device to register notifications.");
    try {
      await Notifications.setNotificationChannelAsync("pharmacy-updates", {
        name: "Pharmacy updates",
        importance: Notifications.AndroidImportance.HIGH
      });
      const permission = await Notifications.requestPermissionsAsync();
      if (permission.status !== "granted") throw new Error("Notification permission was not granted.");
      const devicePushToken = await Notifications.getDevicePushTokenAsync();
      const token = String(devicePushToken.data || "");
      await callApi("/customer/push/native/subscribe", {
        method: "POST",
        body: JSON.stringify({
          token,
          platform: "android",
          deviceName: Device.modelName || "Android device"
        })
      });
      await SecureStore.setItemAsync(PUSH_TOKEN_KEY, token);
      setMessage("Android pharmacy notifications enabled.");
    } catch (error) {
      setMessage(error.message || "Native notification registration failed.");
    }
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <StatusBar style="light" />
        <ActivityIndicator color="#e0ae18" style={styles.loader} />
      </SafeAreaView>
    );
  }

  const shared = {
    callApi,
    setMessage,
    setScreen,
    refreshControl: <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#e0ae18" />,
    turnstileEnabled
  };

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="light" />
      <View style={styles.header}>
        <View>
          <Text style={styles.eyebrow}>PREMIUM PHARMACY</Text>
          <Text style={styles.title}>Customer Care</Text>
        </View>
        <Text style={styles.cartCount}>{cart.reduce((total, item) => total + item.quantity, 0)}</Text>
      </View>
      {message ? (
        <Pressable style={styles.message} onPress={() => setMessage("")}>
          <Text style={styles.messageText}>{message}</Text>
        </Pressable>
      ) : null}

      {screen === "shop" && <ShopScreen products={products} openProduct={openProduct} addToCart={addToCart} {...shared} />}
      {screen === "product" && <ProductScreen product={selectedProduct} selectedVariantId={selectedVariantId} setSelectedVariantId={setSelectedVariantId} addToCart={addToCart} {...shared} />}
      {screen === "cart" && <CartScreen cart={cart} branches={branches} user={user} updateCartQuantity={updateCartQuantity} setCart={setCart} {...shared} />}
      {screen === "orders" && <OrdersScreen user={user} orders={orders} {...shared} />}
      {screen === "prescription" && <PrescriptionScreen user={user} {...shared} />}
      {screen === "account" && <AccountScreen user={user} completeLogin={completeLogin} logout={logout} enableNativePush={enableNativePush} {...shared} />}

      <View style={styles.tabs}>
        {[
          ["shop", "Shop"],
          ["cart", "Cart"],
          ["prescription", "Rx"],
          ["orders", "Orders"],
          ["account", "Account"]
        ].map(([key, label]) => (
          <Pressable key={key} style={[styles.tab, screen === key && styles.tabActive]} onPress={() => setScreen(key)}>
            <Text style={[styles.tabText, screen === key && styles.tabTextActive]}>{label}</Text>
          </Pressable>
        ))}
      </View>
    </SafeAreaView>
  );
}

function ShopScreen({ products, openProduct, addToCart, refreshControl }) {
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const categoryNames = useMemo(() => {
    const set = new Set(products.map((p) => p.category?.name).filter(Boolean));
    return ["All", ...Array.from(set)];
  }, [products]);
  const filtered = useMemo(() => products.filter((item) => {
    const matchCat = categoryFilter === "All" || item.category?.name === categoryFilter;
    const q = search.trim().toLowerCase();
    const matchQ = !q || `${item.name} ${item.brand || ""} ${item.category?.name || ""}`.toLowerCase().includes(q);
    return matchCat && matchQ;
  }), [products, categoryFilter, search]);

  return (
    <FlatList
      refreshControl={refreshControl}
      contentContainerStyle={styles.list}
      data={filtered}
      keyExtractor={(item) => item._id}
      ListHeaderComponent={(
        <View style={{ gap: 10 }}>
          <PageIntro title="Trusted essentials" text="Shop verified products. Prescription items always go to pharmacist review." />
          <TextInput
            placeholder="Search medicines, brands..."
            placeholderTextColor="#738198"
            style={styles.input}
            value={search}
            onChangeText={setSearch}
          />
          {categoryNames.length > 1 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {categoryNames.map((cat) => (
                <Pressable key={cat} style={[styles.chipPill, categoryFilter === cat && styles.chipPillActive]} onPress={() => setCategoryFilter(cat)}>
                  <Text style={[styles.chipText, categoryFilter === cat && styles.chipTextActive]}>{cat}</Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : null}
        </View>
      )}
      renderItem={({ item }) => (
        <View style={styles.card}>
          {item.images?.[0]?.url ? <Image source={{ uri: item.images[0].url }} style={styles.cardThumb} resizeMode="cover" /> : null}
          <Text style={styles.cardTitle}>{item.name}</Text>
          <Text style={styles.cardMeta}>{item.brand || item.category?.name || "Pharmacy product"}</Text>
          <Text style={styles.price}>Rs. {Number(item.price || 0).toLocaleString()}</Text>
          <Text style={styles.stock}>{item.isPrescriptionRequired ? "Pharmacist review required" : item.stockStatus}</Text>
          <View style={styles.actions}>
            <ActionButton label="Details" onPress={() => openProduct(item)} secondary />
            <ActionButton label="Add" onPress={() => addToCart(item)} disabled={item.stockStatus === "Out of Stock"} />
          </View>
        </View>
      )}
      ListEmptyComponent={<Text style={styles.empty}>No matching products found.</Text>}
    />
  );
}

function ProductScreen({ product, selectedVariantId, setSelectedVariantId, addToCart, setScreen, refreshControl }) {
  if (!product) return <EmptyScreen text="Choose a catalogue product first." action="Open Shop" onPress={() => setScreen("shop")} />;
  const selectedVariant = product.variants?.find((variant) => variant._id === selectedVariantId) || product.variants?.[0];
  const activePrice = selectedVariant?.price ?? product.price;
  const stockStatus = selectedVariant?.stockStatus || product.stockStatus;
  return (
    <ScrollView refreshControl={refreshControl} contentContainerStyle={styles.scroll}>
      <PageIntro title={product.name} text={product.brand || product.category?.name || "Pharmacy product"} />
      <View style={styles.panel}>
        <Text style={styles.priceLarge}>Rs. {Number(activePrice || 0).toLocaleString()}</Text>
        <Text style={styles.stock}>{stockStatus}</Text>
        <Text style={styles.body}>{product.description || "Ask our pharmacist team if you need product information."}</Text>
        {product.safeNotes ? <Text style={styles.safety}>{product.safeNotes}</Text> : null}
      </View>
      {product.variants?.length ? (
        <View style={styles.panel}>
          <Text style={styles.sectionTitle}>Choose pack</Text>
          {product.variants.map((variant) => (
            <Pressable key={variant._id} style={[styles.option, variant._id === selectedVariant?._id && styles.optionActive]} onPress={() => setSelectedVariantId(variant._id)}>
              <Text style={styles.optionText}>{variant.label}</Text>
              <Text style={styles.cardMeta}>Rs. {Number(variant.price || 0).toLocaleString()} / {variant.stockStatus}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <ActionButton label="Add to cart" onPress={() => addToCart(product, selectedVariant)} disabled={stockStatus === "Out of Stock"} />
      <Text style={styles.safety}>Prescription products are not sold automatically. A pharmacist reviews each request before confirmation.</Text>
    </ScrollView>
  );
}

function CartScreen({ cart, branches, user, updateCartQuantity, setCart, callApi, setMessage, setScreen, refreshControl }) {
  const [submitting, setSubmitting] = useState(false);
  const [name, setName] = useState(user?.name || "");
  const [email, setEmail] = useState(user?.email || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [fulfillmentMethod, setFulfillmentMethod] = useState("Store Pickup");
  const [paymentMethod, setPaymentMethod] = useState("Store Pickup");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [deliveryCity, setDeliveryCity] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [discountAmount, setDiscountAmount] = useState(0);
  const [branch, setBranch] = useState(branches.find((item) => item.isDefault)?._id || branches[0]?._id || "");
  const subtotal = cart.reduce((sum, item) => sum + Number(item.price || 0) * item.quantity, 0);
  const total = Math.max(0, subtotal - discountAmount);

  async function applyCoupon() {
    if (!couponCode.trim()) return;
    try {
      const res = await callApi(`/orders/coupons/validate?code=${encodeURIComponent(couponCode.trim())}&subtotal=${subtotal}`);
      setDiscountAmount(Number(res.discount || 0));
      setMessage(`Coupon ${res.code} applied (-Rs. ${Number(res.discount || 0).toLocaleString()}).`);
    } catch (error) {
      setDiscountAmount(0);
      setMessage(error.message || "Invalid coupon code.");
    }
  }

  async function checkout() {
    if (!cart.length || submitting) return;
    if (!user && (!name.trim() || !email.trim() || !phone.trim())) return setMessage("Enter name, email, and phone for guest checkout.");
    if (fulfillmentMethod === "Delivery" && !deliveryAddress.trim()) return setMessage("Enter delivery address.");
    setSubmitting(true);
    try {
      const payload = {
        items: cart.map((item) => ({ product: item._id, variantId: item.selectedVariant?._id, quantity: item.quantity })),
        fulfillmentMethod,
        paymentMethod: fulfillmentMethod === "Delivery" && paymentMethod === "Store Pickup" ? "Bank Transfer" : paymentMethod,
        branch: branch || undefined,
        couponCode: discountAmount > 0 ? couponCode.trim() : undefined,
        delivery: fulfillmentMethod === "Delivery" ? { address: deliveryAddress.trim(), city: deliveryCity.trim() } : undefined,
        pickup: fulfillmentMethod === "Store Pickup" ? { personName: name || user?.name, phone: phone || user?.phone } : undefined
      };
      const order = await callApi(user ? "/orders/checkout" : "/orders/guest-checkout", {
        method: "POST",
        body: JSON.stringify(user ? payload : {
          ...payload,
          customerName: name,
          customerEmail: email,
          customerPhone: phone
        })
      });
      setCart([]);
      setDiscountAmount(0);
      setCouponCode("");
      setMessage(`Order ${order.orderNumber} created for pharmacist/store review.`);
      setScreen(user ? "orders" : "shop");
    } catch (error) {
      setMessage(error.message || "Checkout failed.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!cart.length) return <EmptyScreen text="Your cart is empty." action="Browse products" onPress={() => setScreen("shop")} />;
  return (
    <ScrollView refreshControl={refreshControl} contentContainerStyle={styles.scroll}>
      <PageIntro title="Order cart" text="Staff verify stock, prescription flags, and payment before fulfillment." />
      {cart.map((item) => (
        <View key={item.cartKey} style={styles.card}>
          <Text style={styles.cardTitle}>{item.name}</Text>
          <Text style={styles.cardMeta}>{item.selectedVariant?.label || "Standard pack"}</Text>
          <Text style={styles.price}>Rs. {(item.price * item.quantity).toLocaleString()}</Text>
          <View style={styles.actions}>
            <ActionButton label="-" onPress={() => updateCartQuantity(item.cartKey, -1)} secondary />
            <Text style={styles.quantity}>{item.quantity}</Text>
            <ActionButton label="+" onPress={() => updateCartQuantity(item.cartKey, 1)} secondary />
          </View>
        </View>
      ))}
      <View style={styles.panel}>
        <Text style={styles.sectionTitle}>Fulfillment &amp; Payment</Text>
        <View style={styles.actions}>
          {["Store Pickup", "Delivery"].map((method) => (
            <Pressable key={method} style={[styles.chipPill, fulfillmentMethod === method && styles.chipPillActive]} onPress={() => {
              setFulfillmentMethod(method);
              if (method === "Delivery" && paymentMethod === "Store Pickup") setPaymentMethod("Bank Transfer");
            }}>
              <Text style={[styles.chipText, fulfillmentMethod === method && styles.chipTextActive]}>{method}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.actions}>
          {(fulfillmentMethod === "Store Pickup" ? ["Store Pickup", "Bank Transfer"] : ["Bank Transfer"]).map((pm) => (
            <Pressable key={pm} style={[styles.chipPill, paymentMethod === pm && styles.chipPillActive]} onPress={() => setPaymentMethod(pm)}>
              <Text style={[styles.chipText, paymentMethod === pm && styles.chipTextActive]}>{pm}</Text>
            </Pressable>
          ))}
        </View>
        {fulfillmentMethod === "Delivery" ? (
          <>
            <Field label="Delivery address" value={deliveryAddress} onChangeText={setDeliveryAddress} />
            <Field label="City" value={deliveryCity} onChangeText={setDeliveryCity} />
          </>
        ) : null}
      </View>
      {!user ? (
        <View style={styles.panel}>
          <Field label="Name" value={name} onChangeText={setName} />
          <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" />
          <Field label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        </View>
      ) : null}
      <View style={styles.panel}>
        <Field label="Coupon code" value={couponCode} onChangeText={setCouponCode} autoCapitalize="characters" />
        <ActionButton label="Apply coupon" onPress={applyCoupon} secondary />
      </View>
      {branches.length ? (
        <View style={styles.panel}>
          <Text style={styles.sectionTitle}>Branch</Text>
          {branches.map((item) => (
            <Pressable key={item._id} style={[styles.option, item._id === branch && styles.optionActive]} onPress={() => setBranch(item._id)}>
              <Text style={styles.optionText}>{item.name}</Text>
              <Text style={styles.cardMeta}>{item.address}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <Text style={styles.total}>Total: Rs. {total.toLocaleString()}</Text>
      <ActionButton label={submitting ? "Creating..." : `Place ${fulfillmentMethod.toLowerCase()} order`} onPress={checkout} disabled={submitting} />
    </ScrollView>
  );
}

function OrdersScreen({ user, orders, setScreen, refreshControl }) {
  if (!user) return <EmptyScreen text="Sign in to view private order history." action="Sign in" onPress={() => setScreen("account")} />;
  return (
    <FlatList
      refreshControl={refreshControl}
      contentContainerStyle={styles.list}
      data={orders}
      keyExtractor={(item) => item._id}
      ListHeaderComponent={<PageIntro title="My orders" text="Track staff-reviewed pickup and delivery requests." />}
      renderItem={({ item }) => (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{item.orderNumber}</Text>
          <Text style={styles.stock}>{item.status}</Text>
          <Text style={styles.cardMeta}>{item.fulfillmentMethod} / {item.payment?.status || "Pending payment review"}</Text>
          <Text style={styles.price}>Rs. {Number(item.total || 0).toLocaleString()}</Text>
        </View>
      )}
      ListEmptyComponent={<Text style={styles.empty}>No orders yet.</Text>}
    />
  );
}

function PrescriptionScreen({ user, callApi, setMessage, refreshControl, turnstileEnabled }) {
  const [document, setDocument] = useState(null);
  const [name, setName] = useState(user?.name || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [doctorName, setDoctorName] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [challengeOpen, setChallengeOpen] = useState(false);

  async function chooseDocument() {
    const result = await DocumentPicker.getDocumentAsync({
      type: ["image/jpeg", "image/png", "image/webp", "application/pdf"],
      copyToCacheDirectory: true
    });
    if (!result.canceled) setDocument(result.assets[0]);
  }

  async function submit() {
    if (!document || !name.trim() || !phone.trim()) return setMessage("Choose a document and enter recipient name and phone.");
    if (turnstileEnabled && !turnstileToken) {
      setChallengeOpen(true);
      return;
    }
    setSubmitting(true);
    try {
      const form = new FormData();
      form.append("purpose", "prescription");
      form.append("access", "private");
      form.append("file", {
        uri: document.uri,
        name: document.name || "prescription-upload",
        type: document.mimeType || "application/octet-stream"
      });
      const uploaded = await callApi("/uploads", { method: "POST", body: form });
      await callApi("/prescriptions", {
        method: "POST",
        body: JSON.stringify({
          customerName: name,
          phone,
          doctor: { name: doctorName },
          message: notes,
          turnstileToken: turnstileToken || undefined,
          uploads: [{
            publicId: uploaded.publicId,
            originalName: uploaded.originalName || document.name,
            guestClaimToken: uploaded.guestClaimToken
          }]
        })
      });
      setDocument(null);
      setNotes("");
      setTurnstileToken("");
      setMessage("Prescription received securely for pharmacist review.");
    } catch (error) {
      setMessage(error.message || "Prescription upload failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ScrollView refreshControl={refreshControl} contentContainerStyle={styles.scroll}>
      <PageIntro title="Prescription review" text="Upload a clear image or PDF. This creates a human pharmacist review request, never an automatic medicine sale." />
      <View style={styles.panel}>
        <Field label="Recipient name" value={name} onChangeText={setName} />
        <Field label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        <Field label="Doctor or clinic" value={doctorName} onChangeText={setDoctorName} />
        <Field label="Notes for pharmacist" value={notes} onChangeText={setNotes} multiline />
        <ActionButton label={document ? document.name : "Choose prescription file"} onPress={chooseDocument} secondary />
      </View>
      <Text style={styles.safety}>Private documents use the API upload policy and are visible only to authorized pharmacy staff.</Text>
      <ActionButton label={submitting ? "Uploading..." : "Submit for pharmacist review"} onPress={submit} disabled={submitting || !document} />
      <TurnstileChallenge visible={challengeOpen} onClose={() => setChallengeOpen(false)} onToken={(token) => { setTurnstileToken(token); setChallengeOpen(false); setMessage("Security check complete. Submit again to continue."); }} setMessage={setMessage} />
    </ScrollView>
  );
}

function AccountScreen({ user, completeLogin, logout, enableNativePush, callApi, setMessage, setScreen, refreshControl, turnstileEnabled }) {
  const [authMode, setAuthMode] = useState("login");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [challengeOpen, setChallengeOpen] = useState(false);

  async function submitAuth() {
    if (!email.trim() || !password) return setMessage("Enter your email and password.");
    if (authMode === "register" && (!name.trim() || !phone.trim())) return setMessage("Enter full name and phone number.");
    if (turnstileEnabled && !turnstileToken) {
      setChallengeOpen(true);
      return;
    }
    setSubmitting(true);
    try {
      if (authMode === "register") {
        const result = await callApi("/auth/register", {
          method: "POST",
          body: JSON.stringify({ name: name.trim(), phone: phone.trim(), email: email.trim(), password, turnstileToken: turnstileToken || undefined })
        });
        if (result.token) {
          await completeLogin(result.token, result.user, result.refreshToken);
        } else {
          setMessage(result.message || "Account created. Check your email to verify.");
          setAuthMode("login");
        }
      } else {
        const result = await callApi("/auth/login", {
          method: "POST",
          body: JSON.stringify({ email, password, twoFactorCode: twoFactorCode || undefined, turnstileToken: turnstileToken || undefined })
        });
        if (result.requiresTwoFactor) return setMessage("Enter your authenticator or recovery code.");
        await completeLogin(result.token, result.user, result.refreshToken);
      }
    } catch (error) {
      setMessage(error.message || (authMode === "register" ? "Registration failed." : "Sign-in failed."));
    } finally {
      setTurnstileToken("");
      setSubmitting(false);
    }
  }

  async function resendVerification() {
    try {
      await callApi("/auth/resend-verification", { method: "POST", body: "{}" });
      setMessage("Verification email sent.");
    } catch (error) {
      setMessage(error.message || "Unable to resend verification email.");
    }
  }

  if (user) {
    return (
      <ScrollView refreshControl={refreshControl} contentContainerStyle={styles.scroll}>
        <PageIntro title={user.name} text={user.email} />
        <View style={styles.panel}>
          <Text style={styles.sectionTitle}>Account summary</Text>
          <Text style={styles.body}>Loyalty points: {user.loyaltyPoints || 0}</Text>
          <Text style={styles.body}>Email: {user.emailVerified ? "Verified" : "Verification required before account checkout"}</Text>
          <Text style={styles.body}>Safety: prescription requests remain pharmacist-reviewed.</Text>
        </View>
        {!user.emailVerified && <ActionButton label="Resend verification email" onPress={resendVerification} secondary />}
        <ActionButton label="View orders" onPress={() => setScreen("orders")} />
        <ActionButton label="Enable Android notifications" onPress={enableNativePush} secondary />
        <ActionButton label="Sign out" onPress={() => Alert.alert("Sign out", "Sign out of Premium Pharmacy?", [{ text: "Cancel" }, { text: "Sign out", onPress: logout }])} secondary />
      </ScrollView>
    );
  }

  return (
    <ScrollView refreshControl={refreshControl} contentContainerStyle={styles.scroll}>
      <PageIntro title={authMode === "login" ? "Secure sign in" : "Create account"} text="Use your customer account for private order history and native pharmacy updates." />
      <View style={styles.actions}>
        <ActionButton label="Sign in" onPress={() => setAuthMode("login")} secondary={authMode !== "login"} />
        <ActionButton label="Register" onPress={() => setAuthMode("register")} secondary={authMode !== "register"} />
      </View>
      <View style={styles.panel}>
        {authMode === "register" ? (
          <>
            <Field label="Full Name" value={name} onChangeText={setName} />
            <Field label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
          </>
        ) : null}
        <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry />
        {authMode === "login" ? <Field label="2FA code if enabled" value={twoFactorCode} onChangeText={setTwoFactorCode} keyboardType="number-pad" /> : null}
      </View>
      <ActionButton label={submitting ? "Submitting..." : authMode === "login" ? "Sign in" : "Create account"} onPress={submitAuth} disabled={submitting} />
      <TurnstileChallenge visible={challengeOpen} onClose={() => setChallengeOpen(false)} onToken={(token) => { setTurnstileToken(token); setChallengeOpen(false); setMessage("Security check complete. Continue submitting."); }} setMessage={setMessage} />
    </ScrollView>
  );
}

function TurnstileChallenge({ visible, onClose, onToken, setMessage }) {
  return (
    <Modal animationType="slide" visible={visible} onRequestClose={onClose}>
      <SafeAreaView style={styles.safe}>
        <View style={styles.challengeHeader}>
          <Text style={styles.sectionTitle}>Security check</Text>
          <ActionButton label="Close" onPress={onClose} secondary />
        </View>
        <WebView
          source={{ uri: `${API_URL}/mobile/turnstile` }}
          javaScriptEnabled
          domStorageEnabled
          allowsInlineMediaPlayback
          onMessage={(event) => {
            try {
              const payload = JSON.parse(event.nativeEvent.data);
              if (payload.token) return onToken(payload.token);
              if (payload.error) setMessage(payload.error);
            } catch {
              setMessage("Security challenge response was invalid.");
            }
          }}
        />
      </SafeAreaView>
    </Modal>
  );
}

function PageIntro({ title, text }) {
  return (
    <View style={styles.intro}>
      <Text style={styles.eyebrow}>PREMIUM PHARMACY</Text>
      <Text style={styles.pageTitle}>{title}</Text>
      <Text style={styles.body}>{text}</Text>
    </View>
  );
}

function Field({ label, ...props }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput placeholderTextColor="#738198" style={[styles.input, props.multiline && styles.inputTall]} {...props} />
    </View>
  );
}

function ActionButton({ label, onPress, secondary = false, disabled = false }) {
  return (
    <Pressable style={[styles.button, secondary && styles.buttonSecondary, disabled && styles.buttonDisabled]} onPress={onPress} disabled={disabled}>
      <Text style={[styles.buttonText, secondary && styles.buttonTextSecondary]} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

function EmptyScreen({ text, action, onPress }) {
  return (
    <View style={styles.emptyScreen}>
      <Text style={styles.empty}>{text}</Text>
      <ActionButton label={action} onPress={onPress} />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#070d17", paddingTop: Platform.OS === "android" ? Constants.statusBarHeight : 0 },
  cardThumb: { width: "100%", height: 140, borderRadius: 6, marginBottom: 8, backgroundColor: "#0c1523" },
  chipPill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: "#31445f", backgroundColor: "#101a2a" },
  chipPillActive: { borderColor: "#e0ae18", backgroundColor: "#282619" },
  chipText: { color: "#aab6c8", fontSize: 12, fontWeight: "700" },
  chipTextActive: { color: "#f7c93d" },
  header: { minHeight: 72, paddingHorizontal: 18, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: "#1d2a3d", flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  eyebrow: { color: "#e0ae18", fontSize: 11, fontWeight: "800" },
  title: { color: "#f8fbff", fontSize: 22, fontWeight: "800", marginTop: 3 },
  cartCount: { minWidth: 32, height: 32, borderRadius: 16, backgroundColor: "#e0ae18", color: "#101722", textAlign: "center", textAlignVertical: "center", fontWeight: "900" },
  message: { backgroundColor: "#18263a", borderBottomWidth: 1, borderBottomColor: "#2c415f", paddingHorizontal: 16, paddingVertical: 10 },
  messageText: { color: "#e7edf6", fontSize: 12, lineHeight: 17 },
  loader: { marginTop: 80 },
  list: { padding: 16, paddingBottom: 96, gap: 12 },
  scroll: { padding: 16, paddingBottom: 96, gap: 12 },
  intro: { paddingVertical: 8, gap: 6 },
  pageTitle: { color: "#f8fbff", fontSize: 27, fontWeight: "900" },
  body: { color: "#b9c8d9", fontSize: 14, lineHeight: 20 },
  card: { padding: 16, borderWidth: 1, borderColor: "#213047", backgroundColor: "#101a2a", borderRadius: 8, gap: 4 },
  panel: { padding: 16, borderWidth: 1, borderColor: "#213047", backgroundColor: "#101a2a", borderRadius: 8, gap: 12 },
  cardTitle: { color: "#f8fbff", fontSize: 17, fontWeight: "800" },
  cardMeta: { color: "#aab6c8", fontSize: 12, lineHeight: 17 },
  price: { color: "#f7c93d", fontSize: 16, fontWeight: "800", marginTop: 8 },
  priceLarge: { color: "#f7c93d", fontSize: 24, fontWeight: "900" },
  stock: { color: "#c6d5e8", fontSize: 12, marginTop: 3 },
  safety: { color: "#d9c37a", backgroundColor: "#302918", borderWidth: 1, borderColor: "#665321", padding: 12, borderRadius: 8, fontSize: 12, lineHeight: 18 },
  actions: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12 },
  button: { minHeight: 42, minWidth: 72, paddingHorizontal: 15, paddingVertical: 11, borderRadius: 7, backgroundColor: "#e0ae18", alignItems: "center", justifyContent: "center" },
  buttonSecondary: { backgroundColor: "#18263a", borderWidth: 1, borderColor: "#344966" },
  buttonDisabled: { opacity: 0.45 },
  buttonText: { color: "#101722", fontWeight: "900", fontSize: 13 },
  buttonTextSecondary: { color: "#ecf2fb" },
  quantity: { color: "#f8fbff", minWidth: 26, textAlign: "center", fontWeight: "900" },
  total: { color: "#f8fbff", fontSize: 20, fontWeight: "900", marginVertical: 8 },
  sectionTitle: { color: "#f8fbff", fontSize: 16, fontWeight: "800" },
  option: { borderWidth: 1, borderColor: "#2b3d58", backgroundColor: "#121f32", padding: 12, borderRadius: 7, gap: 2 },
  optionActive: { borderColor: "#e0ae18", backgroundColor: "#282619" },
  optionText: { color: "#f8fbff", fontWeight: "800" },
  field: { gap: 5 },
  label: { color: "#d8e1ee", fontSize: 12, fontWeight: "800" },
  input: { minHeight: 42, paddingHorizontal: 12, paddingVertical: 10, color: "#f8fbff", borderWidth: 1, borderColor: "#31445f", borderRadius: 7, backgroundColor: "#0c1523" },
  inputTall: { minHeight: 86, textAlignVertical: "top" },
  empty: { color: "#aab6c8", padding: 20, textAlign: "center", lineHeight: 20 },
  emptyScreen: { flex: 1, justifyContent: "center", alignItems: "center", padding: 28, gap: 12 },
  challengeHeader: { minHeight: 64, paddingHorizontal: 16, flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderBottomWidth: 1, borderBottomColor: "#1d2a3d" },
  tabs: { minHeight: 62, flexDirection: "row", borderTopWidth: 1, borderTopColor: "#1d2a3d", backgroundColor: "#0b1422" },
  tab: { flex: 1, alignItems: "center", justifyContent: "center", borderTopWidth: 2, borderTopColor: "transparent" },
  tabActive: { borderTopColor: "#e0ae18", backgroundColor: "#121d2d" },
  tabText: { color: "#8c9aae", fontSize: 11, fontWeight: "800" },
  tabTextActive: { color: "#f7c93d" }
});
