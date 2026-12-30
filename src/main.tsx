import { createRoot } from 'react-dom/client'
import { BackgroundTest } from './BackgroundTest'

createRoot(document.getElementById('root')!).render(<BackgroundTest />)
if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`)
