import { BrowserRouter, Routes, Route } from "react-router-dom"
import Login from "./pages/Login"
import Register from  "./pages/Register"
//import Home from "./pages/Home"
import NotFound from "./pages/NotFound"
import ProtectedRoute from "../src/components/ProtectedRoute"
import Category from "./components/Category"
//import TakeQuiz from "./components/TakeQuiz"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Logout from "./pages/Logout"
import { lazy, Suspense, useEffect } from "react"
import { loadPhonemeAliases } from "./components/azurePronunciation/phonemeAliases"


const Home = lazy(() => import("./pages/Home"))
const TakeQuiz = lazy(() => import("./components/TakeQuiz"))
const TakeVideoQuiz = lazy(() => import("./components/TakeVideoQuiz"))
const TakeReadingQuiz = lazy(() => import("./components/TakeReadingQuiz"))


const queryClient = new QueryClient()

function RegisterAndLogout() {
  localStorage.clear()
  return <Register />
}

function App() {
  // The phoneme labels (teacher app → Phoneme Aliases), for the IPA shown in the speaking views.
  useEffect(() => { void loadPhonemeAliases(); }, []);

  return (
    <Suspense fallback={<div>Loading...</div>}>
    <QueryClientProvider client={queryClient}>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={
          <ProtectedRoute>
            <Home />
          </ProtectedRoute>}
        >
          <Route path="categories/:category_id" element={<Category />} />
          <Route path="categories/:category_id/take_quiz/:quiz_id" element={<TakeQuiz />} />
          <Route path="categories/:category_id/take_video_quiz/:quiz_id" element={<TakeVideoQuiz />} />
          <Route path="categories/:category_id/take_reading_quiz/:quiz_id" element={<TakeReadingQuiz />} />
        </Route>
        <Route path="/login" element={<Login />} />
        <Route path="/logout" element={<Logout />} />
        <Route path="/register" element={<RegisterAndLogout />} />
        <Route path="*" element={<NotFound />}></Route>
      </Routes>
    </BrowserRouter>
    </QueryClientProvider>
    </Suspense>
  )
}

export default App

//   <Route path="sub_categories/:sub_category_id/take_quiz/:quiz_id" element={<TakeQuiz />} />

/*
import React from "react";
import ReactDOM from "react-dom";
import App from "./App";
import { WebSocketProvider } from "./context/WebSocketContext";

const wsUrl = `${import.meta.env.VITE_WS_PROTOCOL}://${import.meta.env.VITE_WS_URL}/ws/socket-server/`;

ReactDOM.render(
  <React.StrictMode>
    <WebSocketProvider wsUrl={wsUrl}>
      <App />
    </WebSocketProvider>
  </React.StrictMode>,
  document.getElementById("root")
);
*/
