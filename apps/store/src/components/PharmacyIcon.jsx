import React from 'react';
import * as Lucide from 'lucide-react';

const iconMap = {
  'home': Lucide.Home,
  'shop': Lucide.Store,
  'store': Lucide.Store,
  'cart': Lucide.ShoppingCart,
  'shopping-bag': Lucide.ShoppingBag,
  'shopping-cart': Lucide.ShoppingCart,
  'profile': Lucide.User,
  'user': Lucide.User,
  'search': Lucide.Search,
  'notification': Lucide.Bell,
  'settings': Lucide.Settings,
  'upload': Lucide.Upload,
  'check': Lucide.Check,
  'document': Lucide.FileText,
  'file': Lucide.File,
  'tag': Lucide.Tag,
  'award': Lucide.Award,
  'moon': Lucide.Moon,
  'sun': Lucide.Sun,
  'menu': Lucide.Menu,
  'x': Lucide.X,
  'truck': Lucide.Truck,
  'credit-card': Lucide.CreditCard
};

const PharmacyIcon = ({ name, size = 24, color = 'currentColor', className = '', ...props }) => {
  const IconComponent = iconMap[name] || Lucide.PlusCircle; // Fallback

  return (
    <IconComponent 
      size={size} 
      color={color} 
      strokeWidth={2}
      className={`PharmacyIcon ${className}`}
      {...props} 
    />
  );
};

export default PharmacyIcon;
