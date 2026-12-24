import React from 'react'
import ReactDOM from 'react-dom/client'
import AppShell from './AppShell.jsx'
import './index.css' // ここでCSSを読み込みます

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AppShell />
  </React.StrictMode>,
)