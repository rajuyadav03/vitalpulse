import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource-variable/instrument-sans';
import './styles/app.css';
import './styles/pages.css';
import './styles/windows.css';
import App from './App';
import TitleBar from './components/TitleBar';
import { errorText } from './lib/format';
import Notice from './pages/Notice';
import Break from './pages/Break';
import Hint from './pages/Hint';
import Mini from './pages/Mini';

class ErrorBoundary extends React.Component {
    state = { error: null };

    static getDerivedStateFromError(error) {
        return { error };
    }

    render() {
        if (!this.state.error) return this.props.children;
        return (
            <div className="shell">
                {!WINDOWS[route] && <TitleBar />}
                <div className="crash">
                    <h1>This page stopped working</h1>
                    <p>Your data is safe. Reload the page to continue.</p>
                    <pre>{errorText(this.state.error)}</pre>
                    <button className="button primary" onClick={() => window.location.reload()}>Reload</button>
                </div>
            </div>
        );
    }
}

function NoBridge() {
    return (
        <div className="shell">
            <div className="crash">
                <h1>Please open the VitalPulse app</h1>
                <p>This address only works inside the desktop app. Run <code>npm start</code> and use the window that opens.</p>
            </div>
        </div>
    );
}

const route = window.location.hash.slice(1);
const WINDOWS = {
    '/notice': <Notice />,
    '/break': <Break />,
    '/hint-blink': <Hint kind="blink" />,
    '/hint-posture': <Hint kind="posture" />,
    '/mini': <Mini />,
};

ReactDOM.createRoot(document.getElementById('root')).render(
    <ErrorBoundary>
        {window.api ? WINDOWS[route] || <App /> : <NoBridge />}
    </ErrorBoundary>,
);
