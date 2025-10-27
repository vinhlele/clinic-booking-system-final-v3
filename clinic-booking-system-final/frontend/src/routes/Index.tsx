import { Routes, Route } from 'react-router-dom';
import RequireAuth from './_guards/RequireAuth';
import RequireRole from './_guards/RequireRole';

// Pages dùng chung (guest + patient)
import PublicLayout from '../components/common/PublicLayout';
import Home from '../pages/guest/Home';
import Login from '../pages/Login';
import Register from '../pages/Register';
import Appointment from '../pages/guest/Appointment';
import OAuth2Callback from '../pages/OAuth2Callback';
import RegisterAdmin from '../pages/admin/RegisterAdmin';

// Trang patient
import Profile from '../components/user/Profile';

//Trang bị lỗi
import NotFound from '../components/errors/NotFound';
import Forbidden from '../components/errors/Forbidden';

//Trang admin
import AdminLayout from '../components/adminlayouts/AdminLayout';
import AdminDashboard from '../pages/admin/AdminDashboard';
import AdminDoctor from '../pages/admin/AdminDoctor';
import AdminSpecialty from '../pages/admin/AdminSpecialty';
import AdminReceptionist from '../pages/admin/AdminReceptionist';
import AdminCreateUser from '../pages/admin/AdminCreateUser';
import AdminDoctorShifts from '../pages/admin/AdminDoctorShifts';
//Trang doctor
import DoctorLayout from '../components/doctorlayouts/DoctorLayout';
import DoctorDashboard from '../pages/doctor/DoctorDashboard';
import DoctorShifts from '../pages/doctor/DoctorShifts';
import CreateShift from '../pages/doctor/CreateShift';




export default function AppRoutes() {
  return (
    <Routes>
      {/* Guest/public */}
      <Route element={<PublicLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/admin/register-admin" element={<RegisterAdmin />} />
        <Route path="/appointment" element={<Appointment />} />
        <Route path="/oauth2/callback" element={<OAuth2Callback />} />
      
        {/* Patient-only */}
        <Route element={<RequireAuth />}>
          <Route element={<RequireRole allow={['Patient']} />}>
            <Route path="/users/me" element={<Profile />} />
          </Route>
        </Route>
      </Route>

      {/* Patient-only */}
      <Route element={<RequireAuth />}>
        <Route element={<RequireRole allow={['Admin']} />}>
          <Route element={<AdminLayout />}>
            <Route path="/admin/dashboard" element={<AdminDashboard/>} />
            <Route path="/doctors" element={<AdminDoctor />} />
            <Route path="/doctors/by-specialty/:specialtyId" element={<AdminDoctor />} />
            <Route path="/admin/create-user" element={<AdminCreateUser />} />
            <Route path="/doctors/:id" element={<AdminDoctor />} />
            <Route path="/update-doctor/:id" element={<AdminDoctor />} />
            <Route path="/receptionists/all" element={<AdminReceptionist />} />
            <Route path="/receptionists/:id" element={<AdminReceptionist />} />
            <Route path="/receptionists/update/:id" element={<AdminReceptionist />} />
            <Route path="/specialties/all" element={<AdminSpecialty/>} />
            <Route path="/specialties/create" element={<AdminSpecialty/>} />
            <Route path="/specialties/update/:id" element={<AdminSpecialty />} />
            <Route path="/admin/shifts" element={<AdminDoctorShifts />} />
          </Route>
        </Route>
      </Route>

      {/* Doctor Area */}
      <Route element={<RequireAuth />}>
        <Route element={<RequireRole allow={['Doctor']} />}>
          <Route element={<DoctorLayout />}>
            <Route path="/doctors/dashboard" element={<DoctorDashboard />} />
            <Route path="/doctors/shifts" element={<DoctorShifts />} />
            <Route path="/shifts/create" element={<CreateShift />} />
            {/* Placeholder routes */}
            <Route path="/doctors/appointments" element={<DoctorDashboard />} />
            <Route path="/doctors/patients" element={<DoctorDashboard />} />
          </Route>
        </Route>
      </Route>

      {/* Error*/}
      <Route path="/403" element={<Forbidden/>} />
      <Route path="*" element={<NotFound/>} />
    </Routes>
  );
}
