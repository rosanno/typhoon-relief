import { Navigate, Route, Routes } from "react-router-dom";
import StaffLayout from "./components/StaffLayout";
import { getToken } from "./lib/api";
import Account from "./pages/Account";
import Centers from "./pages/Centers";
import CheckIn from "./pages/CheckIn";
import Dashboard from "./pages/Dashboard";
import Households from "./pages/Households";
import Login from "./pages/Login";
import PublicStatus from "./pages/PublicStatus";
import Relief from "./pages/Relief";
import Vulnerable from "./pages/Vulnerable";

function RequireStaff() {
  return getToken() ? <StaffLayout /> : <Navigate to="/staff/login" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<PublicStatus />} />
      <Route path="/staff/login" element={<Login />} />
      <Route path="/staff" element={<RequireStaff />}>
        <Route index element={<Dashboard />} />
        <Route path="centers" element={<Centers />} />
        <Route path="households" element={<Households />} />
        <Route path="vulnerable" element={<Vulnerable />} />
        <Route path="checkin" element={<CheckIn />} />
        <Route path="relief" element={<Relief />} />
        <Route path="account" element={<Account />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
