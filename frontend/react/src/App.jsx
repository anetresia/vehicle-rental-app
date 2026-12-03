import { BrowserRouter, Link, Navigate, Routes, Route, useParams } from "react-router-dom";

import { SignOutProvider } from "./components/SignOutDialog";
import ProtectedRoute from "./components/ProtectedRoute";

// =========================
// PUBLIC PAGES
// =========================
import Login from "./pages/Login";
import Register from "./pages/Register";

// =========================
// CUSTOMER PAGES
// =========================
import Home from "./pages/Home";
import Vehicles from "./pages/Vehicles";
import VehicleDetails from "./pages/VehicleDetails";

import Profile from "./pages/customer/Profile";
import MyBookings from "./pages/customer/MyBookings";
import BookingDetails from "./pages/customer/BookingDetails";

// =========================
// ADMIN PAGES
// =========================
import AdminDashboard from "./pages/admin/Dashboard";
import AdminVehicles from "./pages/admin/Vehicles";
import AdminCustomers from "./pages/admin/Customers";
import AdminBookings from "./pages/admin/Bookings";


function VehicleRoute() {
  const { id } = useParams();
  return <VehicleDetails key={id} />;
}

function BookingDetailsRoute() {
  const { id } = useParams();
  return <BookingDetails key={id} />;
}

function NotFound() {
  const role = localStorage.getItem("role");
  const home = role === "admin" ? "/admin" : "/home";

  return (
    <main>
      <h1>Page not found</h1>
      <Link to={home}>Return to home</Link>
    </main>
  );
}

function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <SignOutProvider>
      <Routes>

        {/* =========================
            PUBLIC ROUTES
        ========================= */}

        {/* App open pannumbothu Login page */}
        <Route path="/" element={<Home />} />

        <Route path="/login" element={<Login />} />

        <Route path="/register" element={<Register />} />


        {/* =========================
            CUSTOMER PROTECTED ROUTES
        ========================= */}

        <Route
          path="/home"
          element={
            <ProtectedRoute>
              <Home />
            </ProtectedRoute>
          }
        />

        <Route
          path="/vehicles"
          element={
            <Vehicles />
          }
        />

        <Route
          path="/vehicles/:id"
          element={
            <VehicleRoute />
          }
        />

        <Route
          path="/profile"
          element={
            <ProtectedRoute>
              <Profile />
            </ProtectedRoute>
          }
        />

        <Route
          path="/my-bookings"
          element={
            <ProtectedRoute>
              <MyBookings />
            </ProtectedRoute>
          }
        />

        <Route
          path="/my-bookings/:id"
          element={
            <ProtectedRoute>
              <BookingDetailsRoute />
            </ProtectedRoute>
          }
        />

        <Route
          path="/booking/:id"
          element={
            <VehicleRoute />
          }
        />


        {/* =========================
            ADMIN PROTECTED ROUTES
        ========================= */}

        <Route
          path="/admin"
          element={
            <ProtectedRoute adminOnly>
              <AdminDashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/vehicles"
          element={
            <ProtectedRoute adminOnly>
              <AdminVehicles />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/vehicles/add"
          element={
            <ProtectedRoute adminOnly>
              <Navigate to="/admin/vehicles" replace />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/vehicles/edit/:id"
          element={
            <ProtectedRoute adminOnly>
              <Navigate to="/admin/vehicles" replace />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/customers"
          element={
            <ProtectedRoute adminOnly>
              <AdminCustomers />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/bookings"
          element={
            <ProtectedRoute adminOnly>
              <AdminBookings />
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<NotFound />} />
      </Routes>
      </SignOutProvider>
    </BrowserRouter>
  );
}

export default App;