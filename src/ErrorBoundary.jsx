import React from 'react';
import { say } from './lib/say.js';
import { reportError } from './lib/error-report.js';

// Last line of defence: if a screen crashes, show a plain message with a reference the
// visitor can quote, instead of a blank page.
export default class ErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { reference: '' }; }
  static getDerivedStateFromError() { return { reference: 'pending' }; }
  componentDidCatch(error) { this.setState({ reference: reportError('render', error) || 'unknown' }); }
  render() {
    if (!this.state.reference) return this.props.children;
    return <main className="app-crash" role="alert" style={{ maxWidth: 560, margin: '15vh auto', padding: '0 20px', fontFamily: 'system-ui, sans-serif' }}>
      <h1>{say('Something went wrong')}</h1>
      <p>{say('Story Bridge hit a problem showing this page. Reloading usually fixes it.')}</p>
      <p><button type="button" onClick={() => window.location.reload()}>{say('Reload')}</button> <a href="/">{say('Go to the home page')}</a></p>
      {this.state.reference !== 'pending' && <p style={{ color: '#5b6560' }}>{say('Reference:')} {this.state.reference}</p>}
    </main>;
  }
}
