import { lazy, StrictMode, Suspense, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useSearchParams } from 'react-router'
import { Home, InfoPage, NotFound, ProductPage, Shop } from './pages.tsx'
import { PreviewBridge } from './blocks.tsx'
import { CartPage, Checkout } from './checkout.tsx'
import { DialogProvider } from './dialogs.tsx'
import { Footer, Header } from './layout.tsx'
import { StoreProvider } from './store.tsx'
import './theme/index.css'

const Admin = lazy(() => import('./admin.tsx'))

function ScrollTop() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return null
}

/** Старі адреси сайту на .NET, щоб збережені посилання й Google працювали далі. */
function OldProduct() {
  const [q] = useSearchParams()
  return <Navigate replace to={q.get('productId') ? `/product/${q.get('productId')}` : '/shop'} />
}

// Після нового деплою файли старої версії зникають: відкрита вкладка перезавантажується й бере нові.
declare global { interface Window { retryAssets: () => void } }
window.addEventListener('vite:preloadError', () => window.retryAssets())
// Сайт пропрацював — лічильник спроб з index.html починається спочатку.
setTimeout(() => { try { sessionStorage.removeItem('retry') } catch { /* сховище вимкнено */ } }, 15_000)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <StoreProvider><DialogProvider>
        <ScrollTop />
        <PreviewBridge />
        <Header />
        <main className="container main-content mb-5">
          <Suspense fallback={null}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/shop" element={<Shop />} />
              <Route path="/product/:id" element={<ProductPage />} />
              <Route path="/cart" element={<CartPage />} />
              <Route path="/checkout" element={<Checkout />} />
              <Route path="/about" element={<InfoPage />} />
              <Route path="/info/:slug" element={<InfoPage />} />
              <Route path="/admin/*" element={<Admin />} />
              {['/Customer/Home/Details', '/Home/Details'].map((p) => <Route key={p} path={p} element={<OldProduct />} />)}
              {['/Customer/Home/Shop', '/Home/Shop'].map((p) => <Route key={p} path={p} element={<Navigate replace to="/shop" />} />)}
              {['/Customer/Home/About', '/Home/About'].map((p) => <Route key={p} path={p} element={<Navigate replace to="/about" />} />)}
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </main>
        <Footer />
      </DialogProvider></StoreProvider>
    </BrowserRouter>
  </StrictMode>,
)
