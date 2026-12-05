import { useEffect } from "react";
import { Route, Routes, useLocation } from "react-router";
import { Toaster } from "sonner";
import Home from "./pages/Home";
import Board from "./pages/Board";
import PostLoad from "./pages/PostLoad";
import Pricing from "./pages/Pricing";
import Activity from "./pages/Activity";
import Login from "./pages/Login";
import NotFound from "./pages/NotFound";

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/board" element={<Board />} />
        <Route path="/post" element={<PostLoad />} />
        <Route path="/pricing" element={<Pricing />} />
        <Route path="/activity" element={<Activity />} />
        <Route path="/login" element={<Login />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      <Toaster position="bottom-right" richColors />
    </>
  );
}
