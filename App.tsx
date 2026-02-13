
import React, { useState, useCallback, useEffect } from 'react';
import { ViewState, Product, CartItem, Order, User, StoreSettings, CourierSettings, Category, PixelSettings } from './types';
import { api } from './BackendAPI';
import Navbar from './components/Navbar';
import ProductLanding from './components/ProductLanding';
import ProductDetailView from './components/ProductDetailView';
import AdminPanel from './components/AdminPanel';
import AdminLogin from './components/AdminLogin';
import UserPanel from './components/UserPanel';

const App: React.FC = () => {
  const [view, setView] = useState<ViewState>('LANDING');
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [isCelebrating, setIsCelebrating] = useState(false);
  
  const [storeSettings, setStoreSettings] = useState<StoreSettings>({
    storeName: 'Amar Bazari',
    logoUrl: 'A',
    currency: 'TK',
    taxPercentage: 10,
    shippingFee: 0
  });

  const [courierSettings, setCourierSettings] = useState<CourierSettings>({
    pathao: { clientId: '', clientSecret: '', storeId: '', username: '', password: '' },
    steadfast: { apiKey: '', secretKey: '', merchantId: '' }
  });

  const [pixelSettings, setPixelSettings] = useState<PixelSettings>({
    pixelId: '',
    appId: '',
    accessToken: '',
    testEventCode: '',
    status: 'Inactive'
  });
  
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [wishlist, setWishlist] = useState<Product[]>([]);

  // Initial Data Fetch
  useEffect(() => {
    console.log("App mounted: Initializing data...");
    const fetchData = async () => {
      try {
        const [p, u] = await Promise.all([
          api.getProducts(),
          api.getUsers()
        ]);
        
        // Static categories for now, as defined in DEFAULT_DB
        const c = [
          { id: '1', name: 'Apparel', isActive: true },
          { id: '2', name: 'Footwear', isActive: true },
          { id: '3', name: 'Accessories', isActive: true },
          { id: '4', name: 'Bags', isActive: true }
        ];

        setProducts(p);
        setCategories(c);
        setUsers(u);
        
        // Fetch orders separately to avoid blocking initial load
        api.getOrders().then(setOrders).catch(err => console.error("Initial orders fetch failed:", err));
        
      } catch (error) {
        console.error("Critical initialization error:", error);
      }
    };
    fetchData();
  }, []); // Only on mount

  // Sync orders whenever view changes to ADMIN to ensure fresh data
  useEffect(() => {
    if (view === 'ADMIN' && isAdminAuthenticated) {
      api.getOrders().then(setOrders).catch(err => console.error("Admin view sync failed:", err));
    }
  }, [view, isAdminAuthenticated]);

  const mainProduct = products.find(p => p.isMain) || products[0];

  const handleProductClick = useCallback((product: Product) => {
    handleOrderNow(product);
  }, []);

  const handleOrderNow = (item: CartItem | Product) => {
    if ('id' in item) {
      const directItem: CartItem = {
        product: item,
        quantity: 1,
        selectedSize: item.sizes[0] || 'M',
        selectedColor: item.colors[0] || '#000'
      };
      setCart([directItem]);
      api.trackEvent('AddToCart', { 
        value: item.price, 
        ids: [item.id],
        email: '', 
        phone: '' 
      });
    } else {
      setCart([item]);
      api.trackEvent('AddToCart', { 
        value: item.product.price * item.quantity, 
        ids: [item.product.id] 
      });
    }
    setView('USER');
  };

  const updateCartItem = (index: number, updates: Partial<CartItem>) => {
    setCart(prev => {
      const next = [...prev];
      next[index] = { ...next[index], ...updates };
      return next;
    });
  };

  const removeFromCart = (index: number) => {
    setCart(prev => prev.filter((_, i) => i !== index));
  };

  const clearCart = () => setCart([]);

  const placeOrder = async (details: { name: string; email: string; phone: string; address: string; location: string; zipCode: string; courier: 'Pathao' | 'SteadFast' | '' }) => {
    if (cart.length === 0) return;
    const totalPrice = cart.reduce((acc, item) => acc + item.product.price * item.quantity, 0);
    const orderId = Math.floor(1000 + Math.random() * 9000).toString();
    const newOrder: Order = {
      id: orderId,
      customerName: details.name,
      customerEmail: details.email,
      customerPhone: details.phone,
      customerAddress: details.address,
      customerLocation: details.location,
      customerZipCode: details.zipCode,
      customerCourierPreference: details.courier as 'Pathao' | 'SteadFast',
      items: [...cart],
      totalPrice,
      paymentStatus: 'Paid',
      orderStatus: 'Pending',
      timestamp: new Date()
    };

    try {
      await api.createOrder(newOrder);
      setOrders(prev => [newOrder, ...prev]);
      
      // Universal Tracking: Purchase
      api.trackEvent('Purchase', {
        value: totalPrice,
        ids: cart.map(item => item.product.id),
        email: details.email,
        phone: details.phone
      });

      clearCart();
    } catch (err) {
      console.error("Failed to place order:", err);
      // In a real app, we might show a toast or alert here
      // But we must preserve the exact UI as much as possible
      throw err; // Re-throw so UserPanel can handle it
    }
  };

  const handleCloseSuccess = () => {
    setView('LANDING');
    setIsCelebrating(true);
    setTimeout(() => {
      setIsCelebrating(false);
    }, 2000);
  };

  const updateProduct = async (updatedProduct: Product) => {
    await api.saveProduct(updatedProduct);
    setProducts(prev => prev.map(p => p.id === updatedProduct.id ? updatedProduct : p));
  };

  const addProduct = async (newProduct: Product) => {
    await api.saveProduct(newProduct);
    setProducts(prev => [newProduct, ...prev]);
  };

  const deleteProduct = async (id: string) => {
    await api.deleteProduct(id);
    setProducts(prev => prev.filter(p => p.id !== id));
  };

  const updateOrder = async (updatedOrder: Order) => {
    await api.updateOrder(updatedOrder);
    setOrders(prev => prev.map(o => o.id === updatedOrder.id ? updatedOrder : o));
  };

  const updateUser = async (updatedUser: User) => {
    await api.updateUser(updatedUser);
    setUsers(prev => prev.map(u => u.id === updatedUser.id ? updatedUser : u));
  };

  const handleAdminLogout = () => {
    setIsAdminAuthenticated(false);
    setView('LANDING');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F9FB] relative overflow-x-hidden">
      {isCelebrating && (
        <div className="fixed inset-0 pointer-events-none z-[300] flex justify-between animate-glowPulse">
          <div className="w-2 h-full bg-gradient-to-b from-indigo-500 via-purple-500 to-indigo-500 blur-md shadow-[0_0_20px_rgba(99,102,241,0.8)]"></div>
          <div className="w-2 h-full bg-gradient-to-b from-indigo-500 via-purple-500 to-indigo-500 blur-md shadow-[0_0_20px_rgba(99,102,241,0.8)]"></div>
        </div>
      )}

      {view !== 'ADMIN' && <Navbar currentView={view} setView={setView} cartCount={cart.length} />}
      
      <main className={`flex-grow ${view !== 'ADMIN' ? 'pt-16' : ''}`}>
        {products.length === 0 ? (
          <div className="flex flex-col items-center justify-center min-h-[60vh]">
            <div className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mb-4"></div>
            <p className="text-gray-500 font-medium">Loading EliteCommerce...</p>
          </div>
        ) : (
          <>
            {view === 'LANDING' && (
              <ProductLanding 
                mainProduct={mainProduct} 
                otherProducts={products.filter(p => p.id !== mainProduct.id)}
                onProductClick={handleProductClick}
                onOrderNow={handleOrderNow}
              />
            )}
            
            {view === 'DETAIL' && selectedProduct && (
              <ProductDetailView 
                product={selectedProduct} 
                onBack={() => setView('LANDING')}
                onOrderNow={handleOrderNow}
                onToggleWishlist={(p) => setWishlist(prev => prev.some(x => x.id === p.id) ? prev.filter(x => x.id !== p.id) : [...prev, p])}
                isWishlisted={wishlist.some(p => p.id === selectedProduct.id)}
              />
            )}

            {view === 'ADMIN' && (
              !isAdminAuthenticated ? (
                <AdminLogin onLoginSuccess={() => setIsAdminAuthenticated(true)} onBack={() => setView('LANDING')} />
              ) : (
                <AdminPanel 
                  products={products} 
                  categories={categories}
                  orders={orders}
                  users={users}
                  storeSettings={storeSettings}
                  courierSettings={courierSettings}
                  pixelSettings={pixelSettings}
                  onUpdate={updateProduct} 
                  onAdd={addProduct} 
                  onDelete={deleteProduct}
                  onUpdateOrder={updateOrder}
                  onUpdateUser={updateUser}
                  onUpdateSettings={setStoreSettings}
                  onUpdateCourierSettings={setCourierSettings}
                  onUpdatePixelSettings={setPixelSettings}
                  onAddCategory={(catName) => setCategories([...categories, { id: Math.random().toString(36).substr(2, 9), name: catName, isActive: true }])}
                  onDeleteCategory={(catId) => setCategories(categories.filter(c => c.id !== catId))}
                  onUpdateCategory={(updatedCat) => setCategories(categories.map(c => c.id === updatedCat.id ? updatedCat : c))}
                  onLogout={handleAdminLogout}
                />
              )
            )}

            {view === 'USER' && (
              <UserPanel 
                cart={cart} 
                users={users}
                orders={orders}
                wishlist={wishlist}
                onViewProduct={setSelectedProduct}
                onPlaceOrder={placeOrder}
                onUpdateCartItem={updateCartItem}
                onRemoveFromCart={removeFromCart}
                onCloseSuccess={handleCloseSuccess}
              />
            )}
          </>
        )}
      </main>

      {view !== 'ADMIN' && (
        <footer className="bg-gray-900 text-white py-12 px-6 mt-12">
          <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-4 gap-8">
            <div>
              <h3 className="text-xl font-bold mb-4">Amar Bazari</h3>
              <p className="text-gray-400 text-sm">Curated premium selections for the modern elite.</p>
            </div>
          </div>
        </footer>
      )}

      <style>{`
        @keyframes glowPulse {
          0% { opacity: 0; }
          25% { opacity: 1; }
          75% { opacity: 1; }
          100% { opacity: 0; }
        }
        .animate-glowPulse {
          animation: glowPulse 2s ease-in-out forwards;
        }
      `}</style>
    </div>
  );
};

export default App;
