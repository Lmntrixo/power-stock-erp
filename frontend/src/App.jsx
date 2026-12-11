import { useState } from "react";
import { Navigate, Routes, Route } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext.jsx";
import { useAuth } from "./context/useAuth.js";
import SplashScreen from "./components/SplashScreen";
import MobileLayout from "./layouts/MobileLayout.jsx";
import Login from "./pages/Login.jsx";
import Catalogue from "./pages/Catalogue.jsx";
import Shops from "./pages/Shops";
import EnterpriseSettings from "./pages/EntrepriseSettings";
import Dashboard from "./pages/Dashboard";
import PublicInvoice from "./pages/PublicInvoice.jsx";
import Expenses from "./pages/Expenses";

import ProductForm from "./pages/ProductForm";
import AdjustStock from "./pages/AdjustStock";
import StockMovements from "./pages/StockMovements";
import Register from "./pages/Register";

import Caisse from "./pages/Caisse.jsx";
import Sales from "./pages/Sales";
import SaleDetail from "./pages/SaleDetail";
import Purchases from "./pages/Purchases";
import PurchaseForm from "./pages/PurchaseForm";
import PurchaseDetail from "./pages/PurchaseDetail";

import Suppliers from "./pages/Supplier";
import SupplierForm from "./pages/SupplierForm";

import Team from "./pages/Team";
import UserForm from "./pages/UserForm";

import Customers from "./pages/Customers";
import CustomerForm from "./pages/CustomerForm";
import Quotes from "./pages/Quotes";
import QuoteForm from "./pages/QuoteForm";

// Bloque les pages privées si l'utilisateur n'est pas connecté
function ProtectedRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-500">
        chargement de la session...
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

function GuestRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-500">
        chargement...
      </div>
    );
  }
  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }
  return children;
}

export default function App() {
  const [showSplash, setShowSplash] = useState(
    () => !sessionStorage.getItem("splash_seen")
  );

  function handleFinishSplash() {
    sessionStorage.setItem("splash_seen", "1");
    setShowSplash(false);
  }

  return (
    <>
      {showSplash && <SplashScreen onFinish={handleFinishSplash} />}

      <AuthProvider>
        <Routes>
          <Route
            path="/login"
            element={
              <GuestRoute>
                <Login />
              </GuestRoute>
            }
          />
          <Route path="/register" element={<Register />} />
          <Route path="/facture/:id" element={<PublicInvoice />} />

          <Route
            element={
              <ProtectedRoute>
                <MobileLayout />
              </ProtectedRoute>
            }
          >
            <Route path="/parametres" element={<EnterpriseSettings />} />
            <Route path="/" element={<Dashboard />} />
            <Route path="/boutiques" element={<Shops />} />
            <Route path="/caisse" element={<Caisse />} />
            <Route path="/catalogue" element={<Catalogue />} />
            <Route path="/catalogue/nouveau" element={<ProductForm />} />
            <Route path="/catalogue/:id/modifier" element={<ProductForm />} />
            <Route path="/stock/ajuster/:id" element={<AdjustStock />} />
            <Route path="/mouvements" element={<StockMovements />} />
            <Route path="/catalogue/:id/historique" element={<StockMovements />} />
            <Route path="/proformas" element={<Quotes />} />
            <Route path="/depenses" element={<Expenses />} />
            <Route path="/proformas/nouveau" element={<QuoteForm />} />
            <Route path="/achats" element={<Purchases />} />
            <Route path="/achats/nouveau" element={<PurchaseForm />} />
            <Route path="/achats/:id" element={<PurchaseDetail />} />
            <Route path="/fournisseurs" element={<Suppliers />} />
            <Route path="/fournisseurs/nouveau" element={<SupplierForm />} />
            <Route path="/fournisseurs/:id/modifier" element={<SupplierForm />} />
            <Route path="/clients" element={<Customers />} />
            <Route path="/clients/nouveau" element={<CustomerForm />} />
            <Route path="/clients/:id/modifier" element={<CustomerForm />} />
            <Route path="/equipe" element={<Team />} />
            <Route path="/equipe/nouveau" element={<UserForm />} />
            <Route path="/ventes" element={<Sales />} />
            <Route path="/ventes/:id" element={<SaleDetail />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </>
  );
}