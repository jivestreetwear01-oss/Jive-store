import { type ComponentType, type Ref, forwardRef, useCallback, useImperativeHandle, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { WebView as RNWebView, type WebViewNavigation } from 'react-native-webview';
import type { WebViewProps } from 'react-native-webview/lib/WebView';
import * as Haptics from 'expo-haptics';
import { APP_UA_SUFFIX, COLORS, SITE_URL } from './config';

// The library's types leave out `ref`, though the component forwards it (for reload()).
type WebViewHandle = { reload: () => void };
const WebView = RNWebView as unknown as ComponentType<WebViewProps & { ref?: Ref<WebViewHandle> }>;

export type StoreScreenHandle = { goTo: (path: string) => void; goHome: () => void };

type Props = { path: string; onCartCount?: (n: number) => void; onSignIn?: (token: string) => void };

const SITE_HOST = new URL(SITE_URL).host;

// Runs inside the page: tells the app the cart size and the shopper's sign-in token (so push
// notifications can be tied to their account), and lets the page ask the app to share a product.
const INJECTED = `
(function () {
  function cartCount() {
    try {
      var raw = localStorage.getItem('jive_cart') || '[]';
      var data = JSON.parse(raw); var items = Array.isArray(data) ? data : (data.items || []);
      return items.reduce(function (n, i) { return n + (Number(i.qty) || 1); }, 0);
    } catch (e) { return 0; }
  }
  function post() {
    window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'cart', count: cartCount(), signedIn: localStorage.getItem('jive_token') || '' }));
  }
  // Keep the phone layout at phone size: no pinch zoom (iPhone reads this from the viewport tag,
  // Android from setBuiltInZoomControls below). Re-applied because page changes rewrite the tag.
  var PHONE = 'width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no';
  function lockZoom() {
    var m = document.querySelector('meta[name=viewport]');
    if (!m) { m = document.createElement('meta'); m.name = 'viewport'; document.head.appendChild(m); }
    if (m.content !== PHONE) m.content = PHONE;
  }
  function tick() { lockZoom(); post(); }
  tick(); setInterval(tick, 2000);
  window.JIVEApp = { share: function (url, title) { window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'share', url: url, title: title })); } };
  document.documentElement.classList.add('in-app');
})();
true;
`;

const StoreScreen = forwardRef<StoreScreenHandle, Props>(function StoreScreen({ path, onCartCount, onSignIn }, ref) {
  const web = useRef<WebViewHandle>(null);
  const [url, setUrl] = useState(SITE_URL + path);
  const [current, setCurrent] = useState(SITE_URL + path);
  const [failed, setFailed] = useState(false);
  // Store-owner pages (/admin) open in the same web view; the admin session is the site's own
  // (its separate admin token in the page's storage), so nothing about it lives in the app.
  const inAdmin = /^https?:\/\/[^/]+\/admin(\/|$|\?)/.test(current);

  useImperativeHandle(ref, () => ({
    goTo: (p: string) => setUrl(SITE_URL + p + (p.includes('?') ? '&' : '?') + 't=' + Date.now()),
    goHome: () => setUrl(SITE_URL + path + (path.includes('?') ? '&' : '?') + 't=' + Date.now()),
  }));

  // Keep shoppers inside the store; open other sites (Instagram, WhatsApp, payment pages that need it) outside.
  const onShouldStart = useCallback((req: { url: string; isTopFrame?: boolean }) => {
    if (req.isTopFrame === false) return true;
    try {
      const u = new URL(req.url);
      if (u.protocol === 'about:' || u.protocol === 'data:' || u.protocol === 'blob:') return true;
      if (u.host === SITE_HOST || u.host === 'www.' + SITE_HOST) return true;
      // Razorpay checkout runs inside the page; let its own pages load in place.
      if (u.host.endsWith('razorpay.com')) return true;
    } catch {
      return true;
    }
    Linking.openURL(req.url).catch(() => {});
    return false;
  }, []);

  const onMessage = useCallback(
    (e: { nativeEvent: { data: string } }) => {
      try {
        const msg = JSON.parse(e.nativeEvent.data);
        if (msg.type === 'cart') {
          onCartCount?.(Number(msg.count) || 0);
          if (msg.signedIn) onSignIn?.(msg.signedIn);
        }
        if (msg.type === 'share') {
          Haptics.selectionAsync().catch(() => {});
          Share.share({ url: msg.url || current, message: msg.title ? `${msg.title} — ${msg.url || current}` : msg.url || current });
        }
      } catch {}
    },
    [onCartCount, onSignIn, current]
  );

  if (failed) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>You're offline</Text>
        <Text style={styles.sub}>Check your connection and try again.</Text>
        <Pressable
          style={styles.btn}
          onPress={() => {
            setFailed(false);
            web.current?.reload();
          }}
        >
          <Text style={styles.btnText}>TRY AGAIN</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.flex}>
      <WebView
        ref={web}
        source={{ uri: url }}
        style={styles.flex}
        applicationNameForUserAgent={APP_UA_SUFFIX}
        injectedJavaScript={INJECTED}
        setBuiltInZoomControls={false}
        setDisplayZoomControls={false}
        onMessage={onMessage}
        onShouldStartLoadWithRequest={onShouldStart}
        onNavigationStateChange={(n: WebViewNavigation) => setCurrent(n.url)}
        onError={() => setFailed(true)}
        allowsBackForwardNavigationGestures
        sharedCookiesEnabled
        pullToRefreshEnabled
        startInLoadingState
        renderLoading={() => (
          <View style={styles.loading}>
            <ActivityIndicator color={COLORS.ink} />
          </View>
        )}
      />
      {inAdmin && (
        <Pressable style={styles.backPill} onPress={() => setUrl(SITE_URL + path + (path.includes('?') ? '&' : '?') + 't=' + Date.now())} accessibilityLabel="Back to the store">
          <Text style={styles.backPillText}>← STORE</Text>
        </Pressable>
      )}
    </View>
  );
});

export default StoreScreen;

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.bg },
  loading: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.bg, padding: 24 },
  title: { color: COLORS.ink, fontSize: 22, fontWeight: '800', letterSpacing: 1 },
  sub: { color: COLORS.muted, marginTop: 8, textAlign: 'center' },
  btn: { marginTop: 20, borderWidth: 1, borderColor: COLORS.ink, paddingHorizontal: 22, paddingVertical: 12 },
  btnText: { color: COLORS.ink, fontWeight: '700', letterSpacing: 2 },
  backPill: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    backgroundColor: COLORS.bg,
    borderColor: '#ffffff55',
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  backPillText: { color: COLORS.ink, fontSize: 11, fontWeight: '700', letterSpacing: 1.5 },
});
