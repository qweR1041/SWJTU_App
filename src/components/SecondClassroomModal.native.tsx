import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState, type ElementRef } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { WebViewMessageEvent } from 'react-native-webview';
import { SecondClassroomRadarChart } from './SecondClassroomRadarChart';
import {
  mobileWebViewLayoutScript,
  StandardWebView,
} from './StandardWebView';
import {
  parseSecondClassroom,
  SecondClassroomData,
  SecondClassroomResponse,
} from '../services/secondClassroom';
import { secondClassroomCache } from '../services/secondClassroomCache';
import { colors, radius, spacing, typography } from '../theme';

const SECOND_CLASSROOM_GRADES_URL =
  'https://ocw.swjtu.edu.cn/yethan/StudentAction?setAction=personGrades';

const captureScript = `
(function () {
  if (window.__JIAODA_SECOND_CLASSROOM_ACTIVE__) {
    if (window.__JIAODA_SECOND_CLASSROOM_FETCH__) {
      void window.__JIAODA_SECOND_CLASSROOM_FETCH__();
    }
    return;
  }
  window.__JIAODA_SECOND_CLASSROOM_ACTIVE__ = true;

  function canProbeGrades() {
    return window.location.hostname === 'ocw.swjtu.edu.cn';
  }

  function isLoginRequest(url) {
    var text = String(url || '');
    return text.indexOf('UserLogin') !== -1 ||
      text.indexOf('UserAction') !== -1 && text.indexOf('userLogin') !== -1;
  }

  function isLoginSuccess(body) {
    try {
      var payload = JSON.parse(body);
      return String(payload && payload.loginStatus) === '1';
    } catch (_) {
      return String(body || '').indexOf('"loginStatus":"1"') !== -1;
    }
  }

  function publishLoginSuccess(body) {
    if (!isLoginSuccess(body)) return;
    try {
      window.ReactNativeWebView.postMessage(JSON.stringify({
        type: 'second-classroom-login-success'
      }));
    } catch (_) {}
  }

  function isAuthenticatedData(body) {
    try {
      var payload = JSON.parse(body);
      return !!payload &&
        (payload.flag === true || String(payload.flag) === 'true') &&
        (Array.isArray(payload.obj) || Array.isArray(payload.datas));
    } catch (_) {
      return false;
    }
  }

  function publish(body) {
    if (!isAuthenticatedData(body)) return false;
    try {
      window.ReactNativeWebView.postMessage(JSON.stringify({
        type: 'second-classroom-data',
        body: body
      }));
      window.__JIAODA_SECOND_CLASSROOM_DONE__ = true;
      return true;
    } catch (_) {}
    return false;
  }

  function isTarget(url, body) {
    var urlText = String(url || '');
    var bodyText = String(body || '');
    return urlText.indexOf('/yethan/StudentAction') !== -1 &&
      (urlText.indexOf('personGrades') !== -1 ||
        urlText.indexOf('scoreList') !== -1 ||
        bodyText.indexOf('setAction=scoreList') !== -1 ||
        bodyText.indexOf('action=personGrades') !== -1);
  }

  var originalOpen = XMLHttpRequest.prototype.open;
  var originalSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url) {
    this.__jiaodaSecondClassroomUrl = url;
    return originalOpen.apply(this, arguments);
  };
  XMLHttpRequest.prototype.send = function (body) {
    var xhr = this;
    xhr.addEventListener('load', function () {
      if (isLoginRequest(xhr.__jiaodaSecondClassroomUrl)) {
        publishLoginSuccess(xhr.responseText);
        window.setTimeout(fetchGrades, 250);
      }
      if (!isTarget(xhr.__jiaodaSecondClassroomUrl, body)) return;
      publish(xhr.responseText);
    });
    return originalSend.apply(this, arguments);
  };

  if (typeof window.fetch === 'function') {
    var originalFetch = window.fetch;
    window.fetch = function (input, init) {
      var url = typeof input === 'string' ? input : input && input.url;
      var requestBody = init && init.body;
      return originalFetch.apply(this, arguments).then(function (response) {
        if (isLoginRequest(url)) {
          response.clone().text().then(publishLoginSuccess).catch(function () {});
          window.setTimeout(fetchGrades, 250);
        }
        if (isTarget(url, requestBody)) {
          response.clone().text().then(publish).catch(function () {});
        }
        return response;
      });
    };
  }

  async function fetchGrades() {
    if (!canProbeGrades() || window.__JIAODA_SECOND_CLASSROOM_DONE__ ||
        window.__JIAODA_SECOND_CLASSROOM_REQUESTING__) {
      return;
    }
    window.__JIAODA_SECOND_CLASSROOM_REQUESTING__ = true;
    try {
      var response = await window.fetch('/yethan/StudentAction', {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
        headers: {
          Accept: 'application/json, text/javascript, */*; q=0.01',
          'Content-Type': 'application/x-www-form-urlencoded',
          'X-Requested-With': 'XMLHttpRequest'
        },
        body: 'setAction=scoreList'
      });
      var body = await response.text();
      publish(body);
    } catch (_) {
    } finally {
      window.__JIAODA_SECOND_CLASSROOM_REQUESTING__ = false;
    }
  }

  window.__JIAODA_SECOND_CLASSROOM_FETCH__ = fetchGrades;
  void fetchGrades();

  var attempts = 0;
  var timer = window.setInterval(function () {
    void fetchGrades();
    attempts += 1;
    if (attempts >= 240 || window.__JIAODA_SECOND_CLASSROOM_DONE__) {
      window.clearInterval(timer);
    }
  }, 2500);

  window.addEventListener('focus', fetchGrades);
  window.addEventListener('pageshow', fetchGrades);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) void fetchGrades();
  });
})();
true;
`;

const mobileLayoutScript = `
(function () {
  function ensureViewport() {
    if (!document.head) return;
    var meta = document.querySelector('meta[name="viewport"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'viewport');
      document.head.appendChild(meta);
    }
    meta.setAttribute(
      'content',
      'width=device-width, initial-scale=1.0, minimum-scale=0.5, maximum-scale=3.0, user-scalable=yes, viewport-fit=cover'
    );
  }

  function revealFocusedField() {
    var active = document.activeElement;
    if (!active || !/^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)) return;
    window.setTimeout(function () {
      try {
        active.scrollIntoView({ block: 'center', behavior: 'smooth' });
      } catch (_) {
        active.scrollIntoView(false);
      }
    }, 180);
  }

  function applyMobileLayout() {
    var root = document.documentElement;
    if (!root) return;
    ensureViewport();
    if (!document.head) return;

    var isLoginPage = !!document.querySelector('#username');
    root.classList.toggle('jiaoda-ocw-login', isLoginPage);

    var style = document.getElementById('jiaoda-second-classroom-layout');
    if (!style) {
      style = document.createElement('style');
      style.id = 'jiaoda-second-classroom-layout';
      document.head.appendChild(style);
    }

    var css = [
      'html, body { width: 100% !important; min-width: 0 !important; max-width: 100% !important; overflow-x: auto !important; overflow-y: auto !important; -webkit-text-size-adjust: 100% !important; text-size-adjust: 100% !important; }',
      'html.jiaoda-ocw-login body { height: auto !important; min-height: 100vh !important; min-height: 100dvh !important; }',
      'html.jiaoda-ocw-login .login_home { width: 100% !important; height: auto !important; min-height: 100vh !important; min-height: 100dvh !important; overflow: visible !important; }',
      'html.jiaoda-ocw-login .login_home > .container { width: 100% !important; max-width: 100% !important; margin: 0 !important; padding: 8px 12px 28px !important; }',
      'html.jiaoda-ocw-login .login_home > .container > .row:first-child { height: auto !important; min-height: 96px !important; }',
      'html.jiaoda-ocw-login .login_home > .container > .row:nth-child(2) { width: 100% !important; height: auto !important; min-height: 520px !important; overflow: visible !important; }',
      'html.jiaoda-ocw-login .login_form { width: 100% !important; min-width: 0 !important; max-width: 100% !important; height: auto !important; min-height: 520px !important; border-radius: 10px !important; }',
      'html.jiaoda-ocw-login .login_form > .container-fluid { width: min(325px, 100%) !important; max-width: 100% !important; margin: 24px auto !important; padding-left: 8px !important; padding-right: 8px !important; }',
      'html.jiaoda-ocw-login #login_user, html.jiaoda-ocw-login #login_user > div { min-width: 0 !important; max-width: 100% !important; }',
      'html.jiaoda-ocw-login #login_user .w-100 { width: 100% !important; }',
      'html.jiaoda-ocw-login #ranstring { min-width: 0 !important; }',
      'html.jiaoda-ocw-login .login_form input, html.jiaoda-ocw-login .login_form select { min-width: 0 !important; max-width: 100% !important; font-size: 16px !important; }',
      'html.jiaoda-ocw-login .login_form img, html.jiaoda-ocw-login .login_foot { max-width: 100% !important; }',
      'html.jiaoda-ocw-login .container, html.jiaoda-ocw-login .row { min-width: 0 !important; }',
      'img { max-width: 100% !important; height: auto !important; }'
    ].join('\\n');

    if (style.textContent !== css) {
      style.textContent = css;
    }
  }

  window.__JIAODA_OCW_MOBILE_LAYOUT__ = applyMobileLayout;
  applyMobileLayout();
  document.addEventListener('DOMContentLoaded', applyMobileLayout);
  window.addEventListener('load', applyMobileLayout);
  window.addEventListener('pageshow', applyMobileLayout);
  document.addEventListener('focusin', revealFocusedField);
  window.addEventListener('resize', revealFocusedField);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', revealFocusedField);
  }

  if (window.MutationObserver && document.documentElement) {
    var queued = false;
    var observer = new MutationObserver(function () {
      if (queued) return;
      queued = true;
      window.requestAnimationFrame(function () {
        queued = false;
        applyMobileLayout();
      });
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }

  var attempts = 0;
  var timer = window.setInterval(function () {
    applyMobileLayout();
    attempts += 1;
    if (attempts >= 30) window.clearInterval(timer);
  }, 300);
})();
true;
`;

type Props = {
  visible: boolean;
  onClose: () => void;
};

type CaptureMessage = {
  type?: string;
  body?: string;
};

function formatUpdatedAt(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatRecordDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value || '时间未知';
  }
  return date.toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
}

function isSecondClassroomLoginCallback(url: string) {
  return (
    url.includes('/yethan/UserLoginForCAS') ||
    /\/yethan\/UserLoginAction(?:\?|$)/.test(url) ||
    /\/yethan\/UserLoadingAction(?:\?|$)/.test(url) ||
    (/\/yethan\/UserLoginForWiseduAction/.test(url) &&
      /[?&]ticket=/.test(url))
  );
}

export function SecondClassroomModal({ visible, onClose }: Props) {
  const { width } = useWindowDimensions();
  const webViewRef = useRef<ElementRef<typeof StandardWebView>>(null);
  const processing = useRef(false);
  const [mode, setMode] = useState<'web' | 'result'>('result');
  const [data, setData] = useState<SecondClassroomData | null>(null);
  const [loading, setLoading] = useState(false);
  const [cacheLoading, setCacheLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const loginCallbackSeen = useRef(false);
  const gradesNavigationAttempted = useRef(false);

  const injectScripts = () => {
    webViewRef.current?.injectJavaScript(
      `${mobileWebViewLayoutScript}\n${captureScript}\n${mobileLayoutScript}`,
    );
  };

  useEffect(() => {
    if (!visible) {
      return;
    }
    processing.current = false;
    setMode('result');
    setLoading(false);
    setCacheLoading(true);
    setErrorMessage('');
    let active = true;
    void secondClassroomCache.load().then((cached) => {
      if (!active) {
        return;
      }
      if (cached) {
        setData(cached);
      } else {
        setData(null);
      }
      setCacheLoading(false);
    });
    return () => {
      active = false;
    };
  }, [visible]);

  useEffect(() => {
    if (!visible || mode !== 'web') {
      return;
    }

    let attempts = 0;
    const timer = setInterval(() => {
      webViewRef.current?.injectJavaScript(
        `${mobileWebViewLayoutScript}\n${captureScript}\n${mobileLayoutScript}`,
      );
      attempts += 1;
      if (attempts >= 240) {
        clearInterval(timer);
      }
    }, 2500);

    return () => clearInterval(timer);
  }, [mode, visible]);

  const openGradesPage = () => {
    if (
      !loginCallbackSeen.current ||
      gradesNavigationAttempted.current
    ) {
      return;
    }

    gradesNavigationAttempted.current = true;
    setLoading(true);
    setTimeout(() => {
      webViewRef.current?.injectJavaScript(`
        if (!window.__JIAODA_SECOND_CLASSROOM_DONE__ &&
            window.location.hostname === 'ocw.swjtu.edu.cn' &&
            window.location.pathname !== '/yethan/StudentAction') {
          window.location.replace('${SECOND_CLASSROOM_GRADES_URL}');
        }
        true;
      `);
    }, 700);
  };

  const handleMessage = async (event: WebViewMessageEvent) => {
    try {
      const message = JSON.parse(event.nativeEvent.data) as CaptureMessage;
      if (message.type === 'second-classroom-login-success') {
        loginCallbackSeen.current = true;
        openGradesPage();
        return;
      }
      if (processing.current) {
        return;
      }
      if (message.type !== 'second-classroom-data' || !message.body) {
        return;
      }
      processing.current = true;
      const payload = JSON.parse(message.body) as SecondClassroomResponse;
      const parsed = parseSecondClassroom(payload);
      await secondClassroomCache.save(parsed);
      setData(parsed);
      setMode('result');
      setLoading(false);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {
      processing.current = false;
      setLoading(false);
      setErrorMessage('已进入第二课堂，但成绩数据解析失败，请重新点击“同步”后再试。');
    }
  };

  const openSync = () => {
    processing.current = false;
    loginCallbackSeen.current = false;
    gradesNavigationAttempted.current = false;
    setErrorMessage('');
    setLoading(true);
    setMode('web');
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <View style={styles.headerCopy}>
            <Text style={styles.title}>第二课堂</Text>
            <Text style={styles.caption}>
              {mode === 'web'
                ? '登录学校统一身份认证后自动读取'
                : data
                  ? `更新于 ${formatUpdatedAt(data.updatedAt)}`
                  : cacheLoading
                    ? '正在读取本机数据'
                    : '暂无已同步数据'}
            </Text>
          </View>
          {mode === 'result' ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="同步第二课堂成绩"
              onPress={openSync}
              style={({ pressed }) => [
                styles.syncButton,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons color={colors.primary} name="sync-outline" size={17} />
              <Text style={styles.syncButtonText}>同步</Text>
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="关闭第二课堂"
            onPress={onClose}
            style={({ pressed }) => [
              styles.headerButton,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons color={colors.ink} name="close" size={22} />
          </Pressable>
        </View>

        {mode === 'web' ? (
          <>
            <View style={styles.statusBar}>
              {loading ? (
                <ActivityIndicator color={colors.primary} size="small" />
              ) : (
                <View style={styles.statusDot} />
              )}
              <Text style={styles.statusText}>
                {loading
                  ? '正在登录并读取第二课堂学时…'
                  : '完成登录后会自动获取成绩'}
              </Text>
            </View>
            {errorMessage ? (
              <View style={styles.errorNotice}>
                <Text style={styles.errorText}>{errorMessage}</Text>
              </View>
            ) : null}
            <View style={styles.webViewContainer}>
              <StandardWebView
                ref={webViewRef}
                source={{ uri: SECOND_CLASSROOM_GRADES_URL }}
                originWhitelist={['https://*', 'http://*']}
                injectedJavaScriptBeforeContentLoaded={`${captureScript}\n${mobileLayoutScript}`}
                injectedJavaScript={`${captureScript}\n${mobileLayoutScript}`}
                onMessage={(event) => void handleMessage(event)}
                onShouldStartLoadWithRequest={(request) => {
                  if (isSecondClassroomLoginCallback(request.url)) {
                    loginCallbackSeen.current = true;
                  }
                  return true;
                }}
                onNavigationStateChange={(state) => {
                  if (isSecondClassroomLoginCallback(state.url)) {
                    loginCallbackSeen.current = true;
                  }
                  setTimeout(injectScripts, 100);
                  setTimeout(injectScripts, 600);
                }}
                onLoadEnd={() => {
                  setLoading(false);
                  injectScripts();
                  setTimeout(injectScripts, 500);
                  setTimeout(injectScripts, 1500);
                  setTimeout(injectScripts, 3500);
                  if (
                    loginCallbackSeen.current &&
                    !gradesNavigationAttempted.current
                  ) {
                    openGradesPage();
                  }
                }}
                onError={() => {
                  setLoading(false);
                  setErrorMessage('第二课堂页面加载失败，请检查网络连接。');
                }}
                sharedCookiesEnabled
                thirdPartyCookiesEnabled
                domStorageEnabled
                javaScriptEnabled
                cacheEnabled
                setSupportMultipleWindows={false}
                startInLoadingState
                renderLoading={() => (
                  <View style={styles.loading}>
                    <ActivityIndicator color={colors.primary} size="large" />
                    <Text style={styles.loadingText}>正在打开学校登录页…</Text>
                  </View>
                )}
                style={styles.webView}
              />
            </View>
          </>
        ) : data ? (
          <ScrollView
            contentContainerStyle={styles.resultContent}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.summaryCard}>
              <View>
                <Text style={styles.summaryLabel}>累计已获取学时</Text>
                <View style={styles.summaryValueRow}>
                  <Text style={styles.summaryValue}>{data.totalEarnedHours}</Text>
                  <Text style={styles.summaryUnit}>学时</Text>
                </View>
                <Text style={styles.summaryRequired}>
                  要求 {data.totalRequiredHours} 学时
                </Text>
              </View>
              <View
                style={[
                  styles.summaryStatus,
                  data.totalEarnedHours >= data.totalRequiredHours
                    ? styles.summaryStatusSuccess
                    : styles.summaryStatusPending,
                ]}
              >
                <Ionicons
                  color={
                    data.totalEarnedHours >= data.totalRequiredHours
                      ? colors.success
                      : colors.coral
                  }
                  name={
                    data.totalEarnedHours >= data.totalRequiredHours
                      ? 'checkmark-circle'
                      : 'alert-circle'
                  }
                  size={17}
                />
                <Text
                  style={[
                    styles.summaryStatusText,
                    {
                      color:
                        data.totalEarnedHours >= data.totalRequiredHours
                          ? colors.success
                          : colors.coral,
                    },
                  ]}
                >
                  {data.totalEarnedHours >= data.totalRequiredHours
                    ? '总学时已满足'
                    : '总学时未满足'}
                </Text>
              </View>
            </View>

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>学时雷达</Text>
              <View style={styles.legend}>
                <View style={[styles.legendDot, styles.legendRequirement]} />
                <Text style={styles.legendText}>毕业要求</Text>
                <View style={[styles.legendDot, styles.legendEarned]} />
                <Text style={styles.legendText}>已获学时</Text>
              </View>
            </View>
            <View style={styles.radarCard}>
              <SecondClassroomRadarChart
                categories={data.categories}
                size={Math.min(width - 56, 340)}
              />
            </View>

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>分类完成情况</Text>
            </View>
            <View style={styles.categoryCard}>
              {data.categories.map((category, index) => {
                const progress =
                  category.requiredHours > 0
                    ? Math.min(1, category.earnedHours / category.requiredHours)
                    : category.earnedHours > 0
                      ? 1
                      : 0;
                return (
                  <View
                    key={category.id}
                    style={[
                      styles.categoryRow,
                      index < data.categories.length - 1 && styles.rowBorder,
                    ]}
                  >
                    <View style={styles.categoryTitleRow}>
                      <Text style={styles.categoryName}>{category.name}</Text>
                      <Text
                        style={[
                          styles.categoryValue,
                          category.completed
                            ? styles.categoryValueSuccess
                            : styles.categoryValueError,
                        ]}
                      >
                        {category.earnedHours} / {category.requiredHours}
                      </Text>
                    </View>
                    <View style={styles.progressTrack}>
                      <View
                        style={[
                          styles.progressFill,
                          {
                            backgroundColor: category.completed
                              ? colors.success
                              : colors.coral,
                            width: `${progress * 100}%`,
                          },
                        ]}
                      />
                    </View>
                  </View>
                );
              })}
            </View>

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>历史记录</Text>
              <Text style={styles.recordCount}>{data.records.length} 条</Text>
            </View>
            {data.records.map((record) => (
              <View key={record.id} style={styles.recordCard}>
                <View style={styles.recordTop}>
                  <Text style={styles.recordCourse} numberOfLines={3}>
                    {record.courseName}
                  </Text>
                  <Text style={styles.recordHours}>{record.hours} 学时</Text>
                </View>
                <View style={styles.recordMetaRow}>
                  <Text style={styles.recordCategory}>{record.categoryName}</Text>
                  <Text style={styles.recordDate}>{formatRecordDate(record.date)}</Text>
                  {record.mark ? (
                    <Text style={styles.recordMark}>成绩 {record.mark}</Text>
                  ) : null}
                </View>
              </View>
            ))}
            {data.records.length === 0 ? (
              <View style={styles.emptyRecords}>
                <Text style={styles.emptyText}>暂无第二课堂历史记录</Text>
              </View>
            ) : null}
          </ScrollView>
        ) : (
          <View style={styles.emptyState}>
            {cacheLoading ? (
              <>
                <ActivityIndicator color={colors.primary} size="large" />
                <Text style={styles.emptyStateTitle}>正在读取本机成绩</Text>
              </>
            ) : (
              <>
                <View style={styles.emptyStateIcon}>
                  <Ionicons
                    color={colors.primary}
                    name="school-outline"
                    size={34}
                  />
                </View>
                <Text style={styles.emptyStateTitle}>暂无第二课堂数据</Text>
                <Text style={styles.emptyStateDescription}>
                  点击右上角“同步”，登录学校统一身份认证。登录成功后会自动获取学时数据并生成雷达图。
                </Text>
              </>
            )}
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: colors.background,
    flex: 1,
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
  },
  headerCopy: {
    flex: 1,
  },
  title: {
    ...typography.heading,
  },
  caption: {
    ...typography.caption,
    fontSize: 11,
    marginTop: 2,
  },
  headerButton: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radius.pill,
    borderWidth: 1,
    height: 42,
    justifyContent: 'center',
    width: 42,
  },
  syncButton: {
    alignItems: 'center',
    backgroundColor: colors.primarySoft,
    borderColor: `${colors.primary}38`,
    borderRadius: radius.pill,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 5,
    height: 42,
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  syncButtonText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  statusBar: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.sm,
  },
  statusDot: {
    backgroundColor: colors.amber,
    borderRadius: radius.pill,
    height: 7,
    width: 7,
  },
  statusText: {
    color: colors.inkMuted,
    fontSize: 11,
  },
  errorNotice: {
    backgroundColor: colors.coralSoft,
    borderRadius: radius.md,
    marginBottom: spacing.sm,
    marginHorizontal: spacing.xl,
    padding: spacing.md,
  },
  errorText: {
    color: '#9B493C',
    fontSize: 11,
  },
  webViewContainer: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    flex: 1,
    minHeight: 0,
    overflow: 'hidden',
  },
  webView: {
    flex: 1,
    minHeight: 0,
  },
  loading: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    bottom: 0,
    justifyContent: 'center',
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  loadingText: {
    ...typography.caption,
    marginTop: spacing.md,
  },
  emptyState: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 44,
    paddingBottom: 72,
  },
  emptyStateIcon: {
    alignItems: 'center',
    backgroundColor: colors.primarySoft,
    borderRadius: radius.pill,
    height: 72,
    justifyContent: 'center',
    marginBottom: spacing.lg,
    width: 72,
  },
  emptyStateTitle: {
    color: colors.ink,
    fontSize: 16,
    fontWeight: '800',
    marginTop: spacing.md,
  },
  emptyStateDescription: {
    color: colors.inkMuted,
    fontSize: 12,
    lineHeight: 20,
    marginTop: spacing.sm,
    textAlign: 'center',
  },
  resultContent: {
    paddingBottom: spacing.xxxl,
    paddingHorizontal: spacing.xl,
  },
  summaryCard: {
    alignItems: 'center',
    backgroundColor: colors.navy,
    borderRadius: radius.xl,
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: spacing.xl,
  },
  summaryLabel: {
    color: 'rgba(255,255,255,0.68)',
    fontSize: 11,
  },
  summaryValueRow: {
    alignItems: 'baseline',
    flexDirection: 'row',
    marginTop: 3,
  },
  summaryValue: {
    color: colors.white,
    fontSize: 38,
    fontWeight: '800',
    letterSpacing: -1,
  },
  summaryUnit: {
    color: colors.white,
    fontSize: 13,
    fontWeight: '700',
    marginLeft: 4,
  },
  summaryRequired: {
    color: 'rgba(255,255,255,0.58)',
    fontSize: 10,
    marginTop: 2,
  },
  summaryStatus: {
    alignItems: 'center',
    borderRadius: radius.pill,
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  summaryStatusSuccess: {
    backgroundColor: 'rgba(230,243,235,0.94)',
  },
  summaryStatusPending: {
    backgroundColor: 'rgba(251,234,230,0.94)',
  },
  summaryStatusText: {
    fontSize: 10,
    fontWeight: '800',
  },
  sectionHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
    marginTop: spacing.xxl,
  },
  sectionTitle: {
    ...typography.subheading,
  },
  legend: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 4,
  },
  legendDot: {
    borderRadius: radius.pill,
    height: 7,
    width: 7,
  },
  legendRequirement: {
    backgroundColor: colors.blue,
  },
  legendEarned: {
    backgroundColor: colors.coral,
    marginLeft: 6,
  },
  legendText: {
    color: colors.inkMuted,
    fontSize: 8,
  },
  radarCard: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
    paddingVertical: spacing.sm,
  },
  categoryCard: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radius.lg,
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
  },
  categoryRow: {
    paddingVertical: spacing.md,
  },
  rowBorder: {
    borderBottomColor: colors.line,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  categoryTitleRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  categoryName: {
    color: colors.ink,
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
  },
  categoryValue: {
    fontSize: 11,
    fontWeight: '800',
  },
  categoryValueSuccess: {
    color: colors.success,
  },
  categoryValueError: {
    color: colors.coral,
  },
  progressTrack: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.pill,
    height: 5,
    marginTop: spacing.sm,
    overflow: 'hidden',
  },
  progressFill: {
    borderRadius: radius.pill,
    height: '100%',
  },
  recordCount: {
    color: colors.inkMuted,
    fontSize: 10,
  },
  recordCard: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radius.md,
    borderWidth: 1,
    marginBottom: spacing.sm,
    padding: spacing.md,
  },
  recordTop: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: spacing.md,
  },
  recordCourse: {
    color: colors.ink,
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 18,
  },
  recordHours: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: '800',
  },
  recordMetaRow: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    marginTop: spacing.sm,
  },
  recordCategory: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.pill,
    color: colors.primaryDark,
    fontSize: 8,
    overflow: 'hidden',
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  recordDate: {
    color: colors.inkSoft,
    fontSize: 8,
  },
  recordMark: {
    color: colors.inkMuted,
    fontSize: 8,
  },
  emptyRecords: {
    alignItems: 'center',
    paddingVertical: spacing.xxxl,
  },
  emptyText: {
    color: colors.inkMuted,
    fontSize: 12,
  },
  pressed: {
    opacity: 0.65,
  },
});
