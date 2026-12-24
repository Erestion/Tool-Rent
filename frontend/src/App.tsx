import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth'
import Layout from './components/Layout'
import Home from './pages/Home'
import Login from './pages/Login'
import Register from './pages/Register'
import ToolPage from './pages/ToolPage'
import Admin from './pages/Admin'
import MyBookings from './pages/MyBookings'
import MyTools from './pages/MyTools'
import NewTool from './pages/NewTool'

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<Home />} />
            <Route path="/my-tools" element={<MyTools />} />
            <Route path="/my-bookings" element={<MyBookings />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="/tools/:id/edit" element={<NewTool />} />
            <Route path="/tools/new" element={<NewTool />} />
            <Route path="/tools/:id" element={<ToolPage />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
