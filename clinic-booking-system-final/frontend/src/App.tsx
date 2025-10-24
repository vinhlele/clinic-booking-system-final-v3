import Header from './components/common/Header';
import Footer from './components/common/Footer';
import AppRoutes from './routes/Index';
import { AuthProvider } from './hooks/useAuth';
import ToastProvider from './components/common/ToastProvider';

export default function App(){
  return (
    <AuthProvider>
      <ToastProvider >
          <Header/>
        <main style={{ flex:1 }}>
          <AppRoutes />
        </main>
          <Footer/>
      </ToastProvider>
    </AuthProvider>
  );
}