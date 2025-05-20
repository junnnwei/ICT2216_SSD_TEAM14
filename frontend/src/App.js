import logo from './logo.svg';
import { useState } from "react";
import './App.css';
import MainChatPage from "./pages/MainChatPage";
import RegisterPage from "./pages/RegisterPage";
import TestPage from "./pages/TestPage";
import { BrowserRouter as Router, Routes, Route } from "react-router-dom";

function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<MainChatPage/>} />
        <Route path="/login" element={<RegisterPage/>} />
        <Route path="/test" element={<TestPage/>} />
      </Routes>
    </Router>
  );
}

export default App;
