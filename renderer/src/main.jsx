import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource-variable/instrument-sans';
import './styles/app.css';
import App from './App';
import Notice from './pages/Notice';
import Break from './pages/Break';

class ErrorBoundary extends React.Component {
    state = { error: null };

    static getDerivedStateFromError(error) {
        return { error };
    }

    render() {
        if (!this.state.error) return this.props.children;
        return (
            <div className="crash">
                <h1>This page stopped working</h1>
                <p>Your data is safe. Reload the page to continue.</p>
                <pre>{String(this.state.error)}</pre>
                <button className="button primary" onClick={() => window.location.reload()}>Reload</button>
            </div>
        );
    }
}

function NoBridge() {
    return (
        <div className="crash">
            <h1>Please open the VitalPulse app</h1>
            <p>This address only works inside the desktop app. Run <code>npm start</code> and use the window that opens.</p>
        </div>
    );
}

const route = window.location.hash.slice(1);
let Page = App;
if (!window.api) Page = NoBridge;
else if (route === '/notice') Page = Notice;
else if (route === '/break') Page = Break;

ReactDOM.createRoot(document.getElementById('root')).render(
    <ErrorBoundary>
        <Page />
    </ErrorBoundary>,
);
