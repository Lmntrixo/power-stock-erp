import {Navigate, Routes,Route } from "react-router-dom";
import { AuthProvider} from "./context/AuthContext.jsx";
import { useAuth } from "./context/useAuth.js";
import MobileLayout from './layouts/MobileLayout.jsx'
import  Login from "./pages/Login.jsx"
import  Catalogue  from "./pages/Catalogue.jsx"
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



// bloque les pages privees si l'utilisateur n'est pas connecte
function ProtectedRoute({children}) {
  const { isAuthenticated,loading} = useAuth();

  if(loading) {
    return(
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

function GuestRoute({children}) {
  const { isAuthenticated, loading} = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-500">
        chargement...
      </div>
    );
  }
  if (isAuthenticated){
    return <Navigate to="/" replace />;
  }
  return children;
}

// ecran temporaire pour verifier que la connexion fonctionne avant de coder MobileLayout et catalogue
function AccueiTemporaire() {
  const { user, activeShop, shops, logout} = useAuth();

  return (
    <div className=" bg-slate-50 p-6 flex items-center justify-center">
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-6 sapace-y-4">
        <h1 className="text-xl font-bold text-slate-900">
          Connecte : {user?.name}
        </h1>
        <p className="text-sm text-slate-600">
          Role: <span className="font-semibold">{user?.role}</span>
        </p>
        <p className="text-sm text-slate-600">
          Boutiques accessibles : {shops.length} - Active : {""}
          <span className="font-semibold">
            {activeShop ? activeShop.name : "Aucune boutique"}
          </span>
        </p>
        <button
          onClick={logout}
          className="px-4 py-2 rounded-lg bg-red-600 text-white text-sm font-medium">
            Se deconnecter
          </button>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route
          path="/login"
          element={
            <GuestRoute>
              <Login />
            </GuestRoute>
          } />
          <Route
            path="/register"
            element={
              <Register />
            } 
            />
            <Route path="/facture/:id" element={<PublicInvoice />} />
            <Route 
              
              element={
                <ProtectedRoute>
                  <MobileLayout />
                </ProtectedRoute>
              } 
              >
                <Route path="/parametres" element={<EnterpriseSettings />} />
                <Route path="/" element={<Dashboard />}/>
                <Route path="/boutiques" element={<Shops />} />
                <Route
                  path="/caisse"
                  element={<Caisse />}
                />
                <Route
                  path="/catalogue"
                  element={<Catalogue />}
                />
                <Route
                  path="/catalogue/nouveau"
                  element={<ProductForm />}
                />
                <Route
                  path="/catalogue/:id/modifier"
                  element={<ProductForm />}
                />
                <Route
                  path="/stock/ajuster/:id"
                  element={<AdjustStock />}
                />
                <Route path="/mouvements" element={<StockMovements />} />
                <Route path="/catalogue/:id/historique" element={<StockMovements />} />
                
                <Route
                  path="/proformas"
                  element={<Quotes />}
                />
                <Route path="/depenses" element={<Expenses />} />
                <Route path="/proformas/nouveau" element={<QuoteForm />} />
                <Route
                  path="/achats"
                  element={<Purchases />} 
                />
                <Route
                 path="/achats/nouveau"
                  element={<PurchaseForm />} 
                />
                  <Route
                    path="/achats/:id"
                    element={<PurchaseDetail 
                  />} 
                />
                <Route
                  path="/fournisseurs"
                  element={<Suppliers />}
                />
                <Route 
                  path="/fournisseurs/nouveau"
                  element={<SupplierForm />}
                />
                <Route
                   path="/fournisseurs/:id/modifier" 
                   element={<SupplierForm />} 
                />
                <Route
                  path="/clients"
                  element={<Customers />}
                />
                <Route path="/clients/nouveau" element={<CustomerForm />} />
                <Route path="/clients/:id/modifier" element={<CustomerForm />} />
                <Route
                  path="/equipe"
                  element={<Team />}
                />
                <Route path="/equipe/nouveau" element={<UserForm />} />
                  <Route path="/ventes" element={<Sales />} />
                  <Route path="/ventes/:id" element={<SaleDetail />} />
                   
                  
            </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      
    </AuthProvider>
    
  );
}