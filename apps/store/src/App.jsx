import { Suspense, lazy } from "react";
import { Route, Routes } from "react-router-dom";
import { Shell } from "./components/Shell.jsx";

const Home = lazy(() => import("./pages/Home.jsx").then((m) => ({ default: m.Home })));
const Shop = lazy(() => import("./pages/Shop.jsx").then((m) => ({ default: m.Shop })));
const ProductDetails = lazy(() => import("./pages/ProductDetails.jsx").then((m) => ({ default: m.ProductDetails })));
const Cart = lazy(() => import("./pages/Cart.jsx").then((m) => ({ default: m.Cart })));
const Checkout = lazy(() => import("./pages/Checkout.jsx").then((m) => ({ default: m.Checkout })));
const PrescriptionUpload = lazy(() => import("./pages/PrescriptionUpload.jsx").then((m) => ({ default: m.PrescriptionUpload })));
const PrescriptionHistory = lazy(() => import("./pages/PrescriptionHistory.jsx").then((m) => ({ default: m.PrescriptionHistory })));
const Profile = lazy(() => import("./pages/Profile.jsx").then((m) => ({ default: m.Profile })));
const Wishlist = lazy(() => import("./pages/Wishlist.jsx").then((m) => ({ default: m.Wishlist })));
const AddressBook = lazy(() => import("./pages/AddressBook.jsx").then((m) => ({ default: m.AddressBook })));
const OrderDetails = lazy(() => import("./pages/OrderDetails.jsx").then((m) => ({ default: m.OrderDetails })));
const OrderLookup = lazy(() => import("./pages/OrderLookup.jsx").then((m) => ({ default: m.OrderLookup })));
const HealthTips = lazy(() => import("./pages/HealthTips.jsx").then((m) => ({ default: m.HealthTips })));
const ChatHistory = lazy(() => import("./pages/ChatHistory.jsx").then((m) => ({ default: m.ChatHistory })));
const ChatSupport = lazy(() => import("./pages/ChatSupport.jsx").then((m) => ({ default: m.ChatSupport })));
const Notifications = lazy(() => import("./pages/Notifications.jsx").then((m) => ({ default: m.Notifications })));
const ProductQuestions = lazy(() => import("./pages/ProductQuestions.jsx").then((m) => ({ default: m.ProductQuestions })));
const Reviews = lazy(() => import("./pages/Reviews.jsx").then((m) => ({ default: m.Reviews })));
const MedicineSubscriptions = lazy(() => import("./pages/MedicineSubscriptions.jsx").then((m) => ({ default: m.MedicineSubscriptions })));
const Complaints = lazy(() => import("./pages/Complaints.jsx").then((m) => ({ default: m.Complaints })));
const Login = lazy(() => import("./pages/Login.jsx").then((m) => ({ default: m.Login })));
const ForgotPassword = lazy(() => import("./pages/PasswordReset.jsx").then((m) => ({ default: m.ForgotPassword })));
const ResetPassword = lazy(() => import("./pages/PasswordReset.jsx").then((m) => ({ default: m.ResetPassword })));
const VerifyEmail = lazy(() => import("./pages/VerifyEmail.jsx").then((m) => ({ default: m.VerifyEmail })));
const StaticPages = () => import("./pages/StaticPages.jsx");
const About = lazy(() => StaticPages().then((m) => ({ default: m.About })));
const Contact = lazy(() => StaticPages().then((m) => ({ default: m.Contact })));
const FAQ = lazy(() => StaticPages().then((m) => ({ default: m.FAQ })));
const Privacy = lazy(() => StaticPages().then((m) => ({ default: m.Privacy })));
const Terms = lazy(() => StaticPages().then((m) => ({ default: m.Terms })));
const NotFound = lazy(() => StaticPages().then((m) => ({ default: m.NotFound })));

const PageLoader = () => (
  <div className="page section-shell" style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minHeight: "60vh", gap: "20px" }}>
    <div className="loading-spinner-circle" />
    <span className="eyebrow" style={{ border: "none", background: "transparent", fontSize: "0.85rem", letterSpacing: "1px" }}>Preparing Luxury Experience...</span>
  </div>
);

export function App() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
         <Route element={<Shell />}>
           <Route index element={<Home />} />
           <Route path="/shop" element={<Shop />} />
           <Route path="/products/:idOrSlug" element={<ProductDetails />} />
           <Route path="/cart" element={<Cart />} />
           <Route path="/checkout" element={<Checkout />} />
           <Route path="/chat" element={<ChatSupport />} />
           <Route path="/chat/:id" element={<ChatHistory />} />
           <Route path="/prescription" element={<PrescriptionUpload />} />
           <Route path="/prescription/history" element={<PrescriptionHistory />} />
           <Route path="/profile" element={<Profile />} />
           <Route path="/profile/addresses" element={<AddressBook />} />
           <Route path="/wishlist" element={<Wishlist />} />
           <Route path="/orders/lookup" element={<OrderLookup />} />
           <Route path="/orders/:id" element={<OrderDetails />} />
           <Route path="/order-lookup" element={<OrderLookup />} />
           <Route path="/notifications" element={<Notifications />} />
           <Route path="/product-questions" element={<ProductQuestions />} />
           <Route path="/reviews" element={<Reviews />} />
           <Route path="/medicine-subscriptions" element={<MedicineSubscriptions />} />
           <Route path="/complaints" element={<Complaints />} />
           <Route path="/health-tips" element={<HealthTips />} />
           <Route path="/about" element={<About />} />
           <Route path="/contact" element={<Contact />} />
           <Route path="/faq" element={<FAQ />} />
           <Route path="/login" element={<Login />} />
           <Route path="/forgot-password" element={<ForgotPassword />} />
           <Route path="/reset-password" element={<ResetPassword />} />
           <Route path="/verify-email" element={<VerifyEmail />} />
           <Route path="/privacy" element={<Privacy />} />
           <Route path="/terms" element={<Terms />} />
           <Route path="*" element={<NotFound />} />
         </Route>
      </Routes>
    </Suspense>
  );
}
