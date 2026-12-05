import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { WebViewMessageEvent } from 'react-native-webview';
import { StandardWebView } from './StandardWebView';
import { useCampus } from '../context/CampusContext';
import { parseYethanNews, YethanNewsResponse } from '../services/yethanNews';

const NEWS_URL = 'https://yhxt.swjtu.edu.cn/study/news/detail';

const captureScript = `
(function () {
  if (window.__JIAODA_NEWS_CAPTURE__) return;
  window.__JIAODA_NEWS_CAPTURE__ = true;

  function isTarget(url) {
    try {
      return new URL(url, window.location.href).pathname ===
        '/yethan/public/web/webPage';
    } catch (_) {
      return false;
    }
  }

  function publish(status, body) {
    try {
      window.ReactNativeWebView.postMessage(JSON.stringify({
        type: 'yethan-news-response',
        status: status,
        body: body
      }));
    } catch (_) {}
  }

  var originalOpen = XMLHttpRequest.prototype.open;
  var originalSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url) {
    this.__jiaodaNewsUrl = url;
    return originalOpen.apply(this, arguments);
  };
  XMLHttpRequest.prototype.send = function () {
    var xhr = this;
    xhr.addEventListener('load', function () {
      if (!isTarget(xhr.__jiaodaNewsUrl)) return;
      var body = xhr.responseType === 'json'
        ? JSON.stringify(xhr.response)
        : xhr.responseText;
      publish(xhr.status, body);
    });
    return originalSend.apply(this, arguments);
  };

  if (typeof window.fetch === 'function') {
    var originalFetch = window.fetch;
    window.fetch = function (input) {
      var url = typeof input === 'string' ? input : input && input.url;
      return originalFetch.apply(this, arguments).then(function (response) {
        if (isTarget(url)) {
          response.clone().text().then(function (body) {
            publish(response.status, body);
          });
        }
        return response;
      });
    };
  }
})();
true;
`;

type CaptureMessage = {
  type?: string;
  status?: number;
  body?: string;
};

export function NewsSyncPortal() {
  const { applyNotices, newsRefreshToken } = useCampus();
  const [loaded, setLoaded] = useState(false);
  const processing = useRef(false);

  useEffect(() => {
    processing.current = false;
    setLoaded(false);
  }, [newsRefreshToken]);

  const handleMessage = (event: WebViewMessageEvent) => {
    if (processing.current) {
      return;
    }

    try {
      const message = JSON.parse(event.nativeEvent.data) as CaptureMessage;
      if (message.type !== 'yethan-news-response' || !message.body) {
        return;
      }

      processing.current = true;
      const payload = JSON.parse(message.body) as YethanNewsResponse;
      const notices = parseYethanNews(payload);
      if (notices.length > 0) {
        applyNotices(notices);
      }
    } catch {
      processing.current = false;
    } finally {
      setLoaded(true);
    }
  };

  if (loaded) {
    return null;
  }

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={styles.hidden}
    >
      <StandardWebView
        key={newsRefreshToken}
        source={{ uri: NEWS_URL }}
        originWhitelist={['https://*']}
        injectedJavaScriptBeforeContentLoaded={captureScript}
        onMessage={handleMessage}
        onError={() => setLoaded(true)}
        javaScriptEnabled
        sharedCookiesEnabled
        thirdPartyCookiesEnabled
        cacheEnabled
        style={styles.webView}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  hidden: {
    height: 2,
    left: -3,
    opacity: 0,
    overflow: 'hidden',
    position: 'absolute',
    top: -3,
    width: 2,
  },
  webView: {
    height: 2,
    width: 2,
  },
});
