import { render } from 'preact';
import './fonts.css';
import './index.css';
import { App } from './app.tsx';

render(<App />, document.getElementById('app') as HTMLElement);
