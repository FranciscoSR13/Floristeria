import { useEffect, useLayoutEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { isSupabaseConfigured, recordSiteVisitor } from "./services/supabase";
import type { SiteVisitorDevice } from "./services/supabase";
import MainLayout from "./layouts/MainLayout";
import Home from "./pages/Home";
import Trabajos from "./pages/Trabajos";
import Nosotros from "./pages/Nosotros";
import Experiencias from "./pages/Experiencias";
import Contacto from "./pages/Contacto";
import CommerceComingSoon from "./pages/CommerceComingSoon";
import Admin from "./pages/Admin";

let fallbackVisitorCountDate: string | null = null;

function getMexicoCityDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Mexico_City",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function getVisitorDeviceType(): SiteVisitorDevice {
  const userAgent = navigator.userAgent;
  const isAppleTablet = /Macintosh/i.test(userAgent) && navigator.maxTouchPoints > 1;
  return /android|iphone|ipad|ipod|mobile|windows phone|iemobile/i.test(userAgent) || isAppleTablet
    ? "mobile"
    : "desktop";
}

function SiteVisitorTracker() {
  const { pathname } = useLocation();

  useEffect(() => {
    if (!isSupabaseConfigured || pathname === "/admin" || pathname === "/login" || pathname === "/cuenta") return;

    const date = getMexicoCityDate();
    let storageAvailable = true;
    try {
      if (window.localStorage.getItem("isabella-visitor-count-date") === date) return;
      window.localStorage.setItem("isabella-visitor-count-date", date);
    } catch {
      storageAvailable = false;
      if (fallbackVisitorCountDate === date) return;
      fallbackVisitorCountDate = date;
    }

    void recordSiteVisitor(getVisitorDeviceType()).catch(() => {
      if (storageAvailable) {
        try {
          if (window.localStorage.getItem("isabella-visitor-count-date") === date) {
            window.localStorage.removeItem("isabella-visitor-count-date");
          }
        } catch {
          fallbackVisitorCountDate = null;
        }
      } else if (fallbackVisitorCountDate === date) {
        fallbackVisitorCountDate = null;
      }
    });
  }, [pathname]);

  return null;
}

function ScrollToTop() {
  const { pathname, hash } = useLocation();

  useLayoutEffect(() => {
    if (!hash) window.scrollTo(0, 0);
  }, [pathname]);

  useEffect(() => {
    if (!hash) return;

    let secondFrame = 0;
    const firstFrame = window.requestAnimationFrame(() => {
      secondFrame = window.requestAnimationFrame(() => {
        document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      });
    });

    return () => {
      window.cancelAnimationFrame(firstFrame);
      window.cancelAnimationFrame(secondFrame);
    };
  }, [pathname, hash]);

  return null;
}

function MobileBackSwipe() {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  useEffect(() => {
    let start: { x: number; y: number } | null = null;

    function onTouchStart(event: TouchEvent) {
      start = null;
      if (window.innerWidth > 820 || event.touches.length !== 1) return;

      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest("a, button, input, select, textarea, [contenteditable='true'], [data-back-swipe-ignore], .works-reel")) return;

      const touch = event.touches[0];
      if (touch.clientX > 28) return;
      start = { x: touch.clientX, y: touch.clientY };
    }

    function onTouchEnd(event: TouchEvent) {
      if (!start || event.changedTouches.length !== 1) {
        start = null;
        return;
      }

      const touch = event.changedTouches[0];
      const deltaX = touch.clientX - start.x;
      const deltaY = Math.abs(touch.clientY - start.y);
      start = null;

      if (deltaX < 80 || deltaY > 90) return;

      if (typeof window.history.state?.idx === "number" && window.history.state.idx > 0) {
        navigate(-1);
      } else if (pathname !== "/") {
        navigate("/", { replace: true });
      }
    }

    function onTouchCancel() {
      start = null;
    }

    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    window.addEventListener("touchcancel", onTouchCancel, { passive: true });
    return () => {
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchCancel);
    };
  }, [navigate, pathname]);

  return null;
}

function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <MobileBackSwipe />
      <SiteVisitorTracker />
      <Routes>
        <Route element={<MainLayout />}>
          <Route path="/" element={<Home />} />
          <Route path="/trabajos" element={<Trabajos />} />
          <Route path="/nosotros" element={<Nosotros />} />
          <Route path="/experiencias" element={<Experiencias />} />
          <Route path="/contacto" element={<Contacto />} />
          <Route path="/login" element={<Navigate to="/" replace />} />
          <Route path="/tienda" element={<CommerceComingSoon />} />
          <Route path="/producto/:id" element={<CommerceComingSoon />} />
          <Route path="/carrito" element={<CommerceComingSoon />} />
          <Route path="/pago" element={<CommerceComingSoon />} />
          <Route path="/metodos-de-pago" element={<CommerceComingSoon />} />
          <Route path="/entregas" element={<CommerceComingSoon />} />
          <Route path="/cuenta" element={<Navigate to="/" replace />} />
          <Route path="/pedidos" element={<CommerceComingSoon />} />
          <Route path="/inventario" element={<CommerceComingSoon />} />
          <Route path="/promociones" element={<CommerceComingSoon />} />
          <Route path="/cotizacion" element={<Navigate to="/contacto#ayuda" replace />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="*" element={<Home />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
