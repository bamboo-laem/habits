import { Component, type ReactNode } from 'react';
import styles from './ErrorScreen.module.css';

function Message() {
  return (
    <main className="page">
      <h1>The app could not open your habits</h1>
      <p className={styles.text}>Nothing was deleted. Reload to try again. If you are in a private window, use a normal one, because private windows can block storage.</p>
      <button className="button primary" onClick={() => location.reload()}>Reload</button>
    </main>
  );
}

/** For errors inside a route. */
export const RouteError = Message;

/** For errors above the router, such as storage that will not open. */
export class ErrorScreen extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? <Message /> : this.props.children;
  }
}
