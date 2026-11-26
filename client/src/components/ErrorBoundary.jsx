import { Component } from 'react'

export default class ErrorBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() { return { failed: true } }

  render() {
    if (this.state.failed) return <main className="app-error"><h1>Something went wrong</h1><p>Refresh this page to continue using The Social Media.</p><button type="button" className="primary" onClick={() => window.location.reload()}>Refresh page</button></main>
    return this.props.children
  }
}
