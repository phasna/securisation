// Point d'entrée de l'application React : monte le composant App dans la page index.html.
// Aucune donnée sensible n'est lue ou stockée ici.
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

const root = ReactDOM.createRoot(
  document.getElementById('root') as HTMLElement
);
root.render(
  <App />
);
