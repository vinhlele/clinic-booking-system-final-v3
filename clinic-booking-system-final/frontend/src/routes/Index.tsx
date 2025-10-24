import { Routes, Route } from 'react-router-dom';
import RequireAuth from './_guards/RequireAuth';
import RequireRole from './_guards/RequireRole';

// Pages dùng chung (guest + patient)
import Home from '../pages/Home';
import Login from '../pages/Login';
import Register from '../pages/Register';
import Appointment from '../pages/Appointment';

// Trang patient
import Profile from '../components/user/Profile';

//Trang bị lỗi
import NotFound from '../components/errors/NotFound';
import Forbidden from '../components/errors/Forbidden';
import OAuth2Callback from '../pages/OAuth2Callback';

export default function AppRoutes() {
  return (
    <Routes>
      {/* Guest/public */}
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/appointment" element={<Appointment />} />
      <Route path="/oauth2/callback" element={<OAuth2Callback />} />

      {/* Patient-only */}
      <Route element={<RequireAuth />}>
        <Route element={<RequireRole allow={['Patient']} />}>
          <Route path="/users/me" element={<Profile />} />
        </Route>
      </Route>

      {/* Error*/}
      <Route path="/403" element={<Forbidden/>} />
      <Route path="*" element={<NotFound/>} />
    </Routes>
  );
}
