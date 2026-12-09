import { useEffect } from "react";
import { Route, Routes, useLocation } from "react-router";
import { Toaster } from "sonner";
import Home from "./pages/Home";
import Board from "./pages/Board";
import Login from "./pages/Login";
import PostLoad from "./pages/PostLoad";
import Pricing from "./pages/Pricing";
import Activity from "./pages/Activity";
import NotFound from "./pages/NotFound";
import Notifications from "./pages/Notifications";
import Settings from "./pages/Settings";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import Verification from "./pages/Verification";
import LoadTrust from "./pages/LoadTrust";
import { DisputeDetail, DisputeList } from "./pages/Disputes";
import Company from "./pages/Company";
import AdminTrust from "./pages/AdminTrust";

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  return <>
    <ScrollToTop />
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/board" element={<Board />} />
      <Route path="/post" element={<PostLoad />} />
      <Route path="/pricing" element={<Pricing />} />
      <Route path="/activity" element={<Activity />} />
      <Route path="/notifications" element={<Notifications />} />
      <Route path="/settings" element={<Settings />} />
      <Route path="/login" element={<Login />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/trust" element={<Verification />} />
      <Route path="/loads/:id/trust" element={<LoadTrust />} />
      <Route path="/disputes" element={<DisputeList />} />
      <Route path="/disputes/:id" element={<DisputeDetail />} />
      <Route path="/company/:id" element={<Company />} />
      <Route path="/admin/trust" element={<AdminTrust />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
    <Toaster position="bottom-right" richColors />
  </>;
}
