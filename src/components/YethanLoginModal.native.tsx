import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState, type ElementRef } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { WebViewMessageEvent } from 'react-native-webview';
import {
  mobileWebViewLayoutScript,
  StandardWebView,
} from './StandardWebView';
import { useCampus } from '../context/CampusContext';
import { fetchYethanPublicConfig } from '../services/yethanPublicConfig';
import {
  parseYethanTimetable,
  YethanTimetableResponse,
} from '../services/yethanTimetable';
import { colors, radius, spacing, typography } from '../theme';
import type { Student } from '../types';

const COURSE_URL =
  'https://yhxt.swjtu.edu.cn/study/teach/course/stu-course-list';

const captureScript = `
(function () {
  if (window.__JIAODA_TIMETABLE_CAPTURE__) {
    if (window.__JIAODA_TIMETABLE_SYNC__) {
      void window.__JIAODA_TIMETABLE_SYNC__();
    }
    return;
  }
  window.__JIAODA_TIMETABLE_CAPTURE__ = true;

  function isTarget(url) {
    try {
      var path = new URL(url, window.location.href).pathname.replace(/\\/$/, '');
      return path === '/yethan/common/course-schedule/student-course-schedule';
    } catch (_) {
      return false;
    }
  }

  function canProbeTimetable() {
    return window.location.hostname === 'yhxt.swjtu.edu.cn';
  }

  function readCookie(name) {
    var prefix = name + '=';
    var parts = String(document.cookie || '').split(';');
    for (var i = 0; i < parts.length; i += 1) {
      var part = parts[i].trim();
      if (part.indexOf(prefix) === 0) {
        return decodeURIComponent(part.slice(prefix.length));
      }
    }
    return '';
  }

  function isSuccessfulTimetable(body) {
    try {
      var payload = JSON.parse(body);
      return String(payload && payload.code) === '00000' &&
        Array.isArray(payload.data);
    } catch (_) {
      return false;
    }
  }

  function publish(status, body) {
    if (!isSuccessfulTimetable(body)) return false;
    try {
      window.ReactNativeWebView.postMessage(JSON.stringify({
        type: 'yethan-timetable-response',
        status: status,
        body: body
      }));
      window.__JIAODA_TIMETABLE_DONE__ = true;
      return true;
    } catch (_) {}
    return false;
  }

  var originalOpen = XMLHttpRequest.prototype.open;
  var originalSend = XMLHttpRequest.prototype.send;
  var originalSetRequestHeader = XMLHttpRequest.prototype.setRequestHeader;

  XMLHttpRequest.prototype.open = function (method, url) {
    this.__jiaodaRequestUrl = url;
    this.__jiaodaRequestHeaders = {};
    return originalOpen.apply(this, arguments);
  };

  XMLHttpRequest.prototype.setRequestHeader = function (name, value) {
    if (!this.__jiaodaRequestHeaders) this.__jiaodaRequestHeaders = {};
    this.__jiaodaRequestHeaders[name] = value;
    return originalSetRequestHeader.apply(this, arguments);
  };

  XMLHttpRequest.prototype.send = function () {
    var xhr = this;
    xhr.addEventListener('load', function () {
      if (!isTarget(xhr.__jiaodaRequestUrl)) return;
      window.__JIAODA_TIMETABLE_HEADERS__ = xhr.__jiaodaRequestHeaders || {};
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

  function observedTimetableEndpoint() {
    try {
      var entries = window.performance.getEntriesByType('resource');
      for (var i = entries.length - 1; i >= 0; i -= 1) {
        if (isTarget(entries[i].name)) return entries[i].name;
      }
    } catch (_) {}
    return '';
  }

  async function requestTimetable() {
    if (window.__JIAODA_TIMETABLE_DONE__ ||
        window.__JIAODA_TIMETABLE_REQUESTING__ ||
        !canProbeTimetable()) {
      return;
    }

    var ytoken = readCookie('ytoken');
    if (!ytoken && observedTimetableEndpoint() === '') return;

    window.__JIAODA_TIMETABLE_REQUESTING__ = true;
    try {
      var endpoint = observedTimetableEndpoint();
      if (!endpoint) {
        endpoint = new URL(
          '/yethan/common/course-schedule/student-course-schedule',
          window.location.origin
        ).href;
      }
      var headers = {
        Accept: 'application/json, text/plain, */*',
        'X-Requested-With': 'XMLHttpRequest'
      };
      if (ytoken) headers.ytoken = ytoken;
      var response = await window.fetch(endpoint, {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
        headers: headers
      });
      var body = await response.text();
      publish(response.status, body);
    } catch (_) {
    } finally {
      window.__JIAODA_TIMETABLE_REQUESTING__ = false;
    }
  }

  async function syncTimetable() {
    if (window.__JIAODA_TIMETABLE_DONE__ || !canProbeTimetable()) return;
    await requestTimetable();
  }

  window.__JIAODA_TIMETABLE_SYNC__ = syncTimetable;
  void syncTimetable();

  var attempts = 0;
  var timer = window.setInterval(function () {
    void syncTimetable();
    attempts += 1;
    if (attempts >= 45 || window.__JIAODA_TIMETABLE_DONE__) {
      window.clearInterval(timer);
    }
  }, 2000);
})();
true;
`;

const mobileLayoutScript = `
(function () {
  if (window.__JIAODA_MOBILE_LAYOUT_ACTIVE__) {
    if (window.__JIAODA_APPLY_MOBILE_LAYOUT__) {
      window.__JIAODA_APPLY_MOBILE_LAYOUT__();
    }
    return;
  }
  window.__JIAODA_MOBILE_LAYOUT_ACTIVE__ = true;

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

  function applyMobileLayout() {
    var root = document.documentElement;
    if (!root) return;
    ensureViewport();
    if (!document.head) return;

    var accountInput = document.querySelector(
      'input[placeholder*="用户名"], input[placeholder*="账号"], .mt-56-div input'
    );
    var loginBox = accountInput
      ? accountInput.closest('.mt-56-div')
      : document.querySelector('.mt-56-div');
    var isLoginPage = !!loginBox;
    if (root.classList.contains('jiaoda-yethan-login') !== isLoginPage) {
      root.classList.toggle('jiaoda-yethan-login', isLoginPage);
    }

    var style = document.getElementById('jiaoda-mobile-webview-layout');
    if (!style) {
      style = document.createElement('style');
      style.id = 'jiaoda-mobile-webview-layout';
      document.head.appendChild(style);
    }

    var css = [
      'html { overflow-x: auto !important; overflow-y: auto !important; -webkit-text-size-adjust: 100% !important; text-size-adjust: 100% !important; }',
      'body { overflow-x: auto !important; overflow-y: auto !important; }',
      'html.jiaoda-yethan-login, html.jiaoda-yethan-login body, html.jiaoda-yethan-login #app, html.jiaoda-yethan-login #app > div, html.jiaoda-yethan-login .page-login-bg {',
      '  width: 100% !important; min-width: 0 !important; max-width: 100% !important;',
      '  height: auto !important; min-height: 100% !important; box-sizing: border-box !important;',
      '}',
      'html.jiaoda-yethan-login body { min-height: 100vh !important; min-height: 100dvh !important; }',
      'html.jiaoda-yethan-login .page-login-bg { overflow: visible !important; }',
      'html.jiaoda-yethan-login #app > div > .section, html.jiaoda-yethan-login #app > div > .section_3 { display: none !important; }',
      'html.jiaoda-yethan-login #app .section_2.pos {',
      '  position: relative !important; inset: auto !important;',
      '  width: 100% !important; min-width: 0 !important; max-width: 100% !important;',
      '  height: auto !important; min-height: 100vh !important; min-height: 100dvh !important;',
      '  display: flex !important; flex-direction: column !important;',
      '  align-items: center !important; justify-content: flex-start !important;',
      '  overflow-x: auto !important; overflow-y: auto !important;',
      '  padding: 36px 16px max(36px, env(safe-area-inset-bottom)) !important;',
      '  box-sizing: border-box !important;',
      '}',
      'html.jiaoda-yethan-login #app .section_2 > .flex-col { flex-shrink: 0 !important; }',
      'html.jiaoda-yethan-login #app .mt-56-div {',
      '  width: 100% !important; max-width: 384px !important; margin: 20px auto 0 !important;',
      '}',
      'html.jiaoda-yethan-login #app .mt-56-div > .flex-col { width: 100% !important; }',
      'html.jiaoda-yethan-login #app .mt-56-div .self-center,',
      'html.jiaoda-yethan-login #app .mt-56-div button,',
      'html.jiaoda-yethan-login #app .mt-56-div .self-stretch {',
      '  width: 100% !important; max-width: 100% !important;',
      '}',
      'html.jiaoda-yethan-login #app .mt-56-div input { font-size: 16px !important; }',
      'html:has(#app .mt-56-div) #app > div > .section, html:has(#app .mt-56-div) #app > div > .section_3 { display: none !important; }',
      'html:has(#app .mt-56-div) #app .section_2.pos:has(.mt-56-div) {',
      '  position: relative !important; inset: auto !important;',
      '  width: 100% !important; min-width: 0 !important; max-width: 100% !important;',
      '  height: auto !important; min-height: 100vh !important; min-height: 100dvh !important;',
      '  display: flex !important; flex-direction: column !important;',
      '  align-items: center !important; justify-content: flex-start !important;',
      '  overflow-x: auto !important; overflow-y: auto !important;',
      '  padding: 36px 16px max(36px, env(safe-area-inset-bottom)) !important;',
      '  box-sizing: border-box !important;',
      '}',
      '#app .mt-56-div { width: 100% !important; max-width: 384px !important; margin: 20px auto 0 !important; }',
      '#app .mt-56-div > .flex-col { width: 100% !important; }',
      '#app .mt-56-div .self-center, #app .mt-56-div button, #app .mt-56-div .self-stretch {',
      '  width: 100% !important; max-width: 100% !important;',
      '}',
      '#app .mt-56-div input { font-size: 16px !important; }'
    ].join('\\n');

    if (style.textContent !== css) {
      style.textContent = css;
    }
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

  window.__JIAODA_APPLY_MOBILE_LAYOUT__ = applyMobileLayout;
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
    var layoutQueued = false;
    var observer = new MutationObserver(function () {
      if (layoutQueued) return;
      layoutQueued = true;
      window.requestAnimationFrame(function () {
        layoutQueued = false;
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

const profileCaptureScript = `
(function () {
  if (window.__JIAODA_PROFILE_ACTIVE__) {
    if (window.__JIAODA_PROFILE_SYNC__) {
      void window.__JIAODA_PROFILE_SYNC__();
    }
    return;
  }
  window.__JIAODA_PROFILE_ACTIVE__ = true;

  function readCookie(name) {
    var prefix = name + '=';
    var parts = String(document.cookie || '').split(';');
    for (var i = 0; i < parts.length; i += 1) {
      var part = parts[i].trim();
      if (part.indexOf(prefix) === 0) {
        return decodeURIComponent(part.slice(prefix.length));
      }
    }
    return '';
  }

  function readStudentIdFromToken() {
    try {
      var token = readCookie('ytoken');
      var parts = token.split('.');
      if (parts.length < 2) return '';
      var encoded = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      while (encoded.length % 4) encoded += '=';
      var payload = JSON.parse(window.atob(encoded));
      return String(payload.sub || payload.studentId || '').trim();
    } catch (_) {
      return '';
    }
  }

  function findValue(source, keys, depth) {
    if (!source || typeof source !== 'object' || depth > 6) return '';
    var normalizedKeys = keys.map(function (key) { return key.toLowerCase(); });
    var entries = Object.entries(source);
    for (var i = 0; i < entries.length; i += 1) {
      var key = String(entries[i][0]).toLowerCase();
      var value = entries[i][1];
      if (normalizedKeys.indexOf(key) !== -1 &&
          (typeof value === 'string' || typeof value === 'number')) {
        var text = String(value).trim();
        if (text) return text;
      }
    }
    for (var j = 0; j < entries.length; j += 1) {
      var found = findValue(entries[j][1], keys, depth + 1);
      if (found) return found;
    }
    return '';
  }

  function validDisplayName(value, studentId) {
    if (typeof value !== 'string' && typeof value !== 'number') return '';
    var text = String(value).trim();
    if (!text || text === studentId || /^[0-9_-]+$/.test(text)) return '';
    return text;
  }

  function readDisplayName(source, studentId) {
    var preferred = findValue(
      source,
      ['realName', 'studentName', 'name', 'passName', 'nickName', 'personName', 'userName', 'xm'],
      0
    );
    var name = validDisplayName(preferred, studentId);
    if (name) return name;

    var accountFallback = findValue(
      source,
      ['passId', 'username', 'accountName'],
      0
    );
    return validDisplayName(accountFallback, studentId);
  }

  function readStorage() {
    var keys = ['userInfo', 'user', 'studentInfo', 'loginInfo', 'userInfoData'];
    var sources = [];
    for (var i = 0; i < keys.length; i += 1) {
      try {
        var raw = window.localStorage.getItem(keys[i]);
        if (raw) {
          var parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') sources.push(parsed);
        }
      } catch (_) {}
    }
    return sources;
  }

  function readVueStore() {
    try {
      var root = document.getElementById('app');
      var vue = root && root.__vue__;
      var store = vue && vue.$store;
      if (!store) return [];
      return [
        store.state && store.state.user,
        store.getters && store.getters.userInfo
      ].filter(Boolean);
    } catch (_) {
      return [];
    }
  }

  function postProfile(profile) {
    var cached = window.__JIAODA_PROFILE_CACHE__ || {};
    var incomingStudentId = profile && profile.studentId
      ? String(profile.studentId).trim()
      : '';
    if (cached.studentId && incomingStudentId &&
        cached.studentId !== incomingStudentId) {
      cached = {};
    }
    ['name', 'studentId', 'college', 'campus', 'initials'].forEach(function (key) {
      var value = profile && profile[key];
      if (typeof value === 'string' && value.trim()) cached[key] = value.trim();
    });

    // ytoken.sub is issued by the school and is the authoritative student ID.
    // The Vuex user object can expose a display name through passId/username.
    var studentId = readStudentIdFromToken() || cached.studentId;
    if (studentId && cached.name && studentId === cached.name) {
      studentId = '';
      delete cached.studentId;
    }
    if (studentId) cached.studentId = studentId;
    if (!cached.name && !cached.studentId) return;

    var fingerprint = JSON.stringify(cached);
    if (fingerprint === window.__JIAODA_PROFILE_FINGERPRINT__) return;
    window.__JIAODA_PROFILE_CACHE__ = cached;
    window.__JIAODA_PROFILE_FINGERPRINT__ = fingerprint;

    try {
      window.ReactNativeWebView.postMessage(JSON.stringify({
        type: 'yethan-profile',
        profile: cached
      }));
    } catch (_) {}

    if (cached.name && cached.studentId && cached.college) {
      window.__JIAODA_PROFILE_COMPLETE__ = true;
    }
  }

  function getAuthHeaders() {
    var headers = Object.assign({}, window.__JIAODA_TIMETABLE_HEADERS__ || {});
    var hasYToken = Object.keys(headers).some(function (key) {
      return key.toLowerCase() === 'ytoken';
    });
    var token = readCookie('ytoken');
    if (!hasYToken && token) headers.ytoken = token;
    delete headers['Content-Type'];
    delete headers['content-type'];
    delete headers['Content-Length'];
    delete headers['content-length'];
    return headers;
  }

  async function readSelfInfo() {
    if (window.__JIAODA_PROFILE_COMPLETE__) return;
    var now = Date.now();
    if (now - (window.__JIAODA_SELF_INFO_AT__ || 0) < 8000) return;
    if (!readCookie('ytoken') && !readStudentIdFromToken()) return;
    window.__JIAODA_SELF_INFO_AT__ = now;

    var paths = [
      '/yethan/student/info/selfInfo',
      '/yethan/common/student/info/selfInfo'
    ];
    for (var i = 0; i < paths.length; i += 1) {
      try {
        var response = await window.fetch(paths[i], {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
          headers: Object.assign({
            Accept: 'application/json, text/plain, */*',
            'X-Requested-With': 'XMLHttpRequest'
          }, getAuthHeaders())
        });
        if (!response.ok) continue;
        var payload = await response.json();
        var info = payload && (payload.data || payload);
        if (!info || typeof info !== 'object') continue;
        var studentId = findValue(info, ['studentId', 'studentNo', 'stuNo', 'username', 'passId'], 0);
        var name = readDisplayName(
          info,
          readStudentIdFromToken() || studentId
        );
        var college = findValue(info, ['collegeName', 'college', 'schoolName', 'deptName', 'departmentName', 'facultyName', 'orgName'], 0);
        var campus = findValue(info, ['campusName', 'campus'], 0);
        postProfile({
          name: name,
          studentId: studentId,
          college: college,
          campus: campus,
          initials: name ? name.slice(0, 1) : ''
        });
        if (name || studentId || college) return;
      } catch (_) {}
    }
  }

  function extractProfile() {
    var sources = readVueStore().concat(readStorage());
    for (var i = 0; i < sources.length; i += 1) {
      var source = sources[i];
      var studentId = findValue(source, ['studentNo', 'studentId', 'stuNo', 'username', 'passId'], 0);
      var name = readDisplayName(
        source,
        readStudentIdFromToken() || studentId
      );
      var college = findValue(source, ['collegeName', 'college', 'deptName', 'departmentName', 'facultyName', 'orgName'], 0);
      var campus = findValue(source, ['campusName', 'campus'], 0);
      if (name || studentId || college || campus) {
        postProfile({
          name: name,
          studentId: studentId,
          college: college,
          campus: campus,
          initials: name ? name.slice(0, 1) : ''
        });
      }
    }
  }

  async function syncProfile() {
    extractProfile();
    await readSelfInfo();
    extractProfile();
  }

  window.__JIAODA_PROFILE_SYNC__ = syncProfile;
  void syncProfile();

  var attempts = 0;
  var timer = window.setInterval(function () {
    void syncProfile();
    attempts += 1;
    if (attempts >= 80) window.clearInterval(timer);
  }, 1500);
})();
true;
`;

const injectedBridgeScript = `${mobileWebViewLayoutScript}\n${captureScript}\n${profileCaptureScript}\n${mobileLayoutScript}`;

type Props = {
  visible: boolean;
  onClose: () => void;
};

type CaptureMessage = {
  type?: string;
  status?: number;
  body?: string;
  profile?: Partial<Student>;
  message?: string;
};

const COURSE_PATH = '/study/teach/course/stu-course-list';

function isCoursePage(url: string) {
  try {
    return new URL(url).pathname.replace(/\/$/, '') === COURSE_PATH;
  } catch {
    return url.includes(COURSE_PATH);
  }
}

export function YethanLoginModal({ visible, onClose }: Props) {
  const { applyTimetable, applyStudentProfile, refreshNews } = useCampus();
  const [status, setStatus] = useState<'loading' | 'ready' | 'success' | 'error'>(
    'loading',
  );
  const [errorMessage, setErrorMessage] = useState('');
  const processing = useRef(false);
  const profileProcessed = useRef(false);
  const timetableCaptured = useRef(false);
  const navigationUrl = useRef(COURSE_URL);
  const recoveryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recoveryFailureTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const webViewRef = useRef<ElementRef<typeof StandardWebView>>(null);

  const clearRecoveryTimers = () => {
    if (recoveryTimer.current) {
      clearTimeout(recoveryTimer.current);
      recoveryTimer.current = null;
    }
    if (recoveryFailureTimer.current) {
      clearTimeout(recoveryFailureTimer.current);
      recoveryFailureTimer.current = null;
    }
  };

  const injectBridge = () => {
    webViewRef.current?.injectJavaScript(injectedBridgeScript);
  };

  const scheduleCaptureRecovery = (url: string) => {
    if (timetableCaptured.current) {
      return;
    }
    if (!isCoursePage(url)) {
      clearRecoveryTimers();
      return;
    }

    clearRecoveryTimers();
    recoveryTimer.current = setTimeout(() => {
      if (!visible || timetableCaptured.current || processing.current) {
        return;
      }

      injectBridge();

      recoveryFailureTimer.current = setTimeout(() => {
        if (!timetableCaptured.current && !processing.current) {
          setStatus('error');
          setErrorMessage(
            '已进入教务系统，但没有检测到学校课表接口响应。请关闭后重新点击同步。',
          );
        }
      }, 30000);
    }, 4500);
  };

  const close = () => {
    clearRecoveryTimers();
    setStatus('loading');
    processing.current = false;
    profileProcessed.current = false;
    timetableCaptured.current = false;
    navigationUrl.current = COURSE_URL;
    onClose();
  };

  useEffect(() => {
    if (!visible) {
      clearRecoveryTimers();
      return;
    }

    processing.current = false;
    profileProcessed.current = false;
    timetableCaptured.current = false;
    navigationUrl.current = COURSE_URL;
    setStatus('loading');
    setErrorMessage('');

    return clearRecoveryTimers;
  }, [visible]);

  const handleMessage = async (event: WebViewMessageEvent) => {
    try {
      const message = JSON.parse(event.nativeEvent.data) as CaptureMessage;
      if (message.type === 'yethan-profile' && message.profile) {
        if (
          message.profile.name ||
          message.profile.studentId ||
          message.profile.college
        ) {
          profileProcessed.current = true;
        }
        applyStudentProfile(message.profile);
        return;
      }
      if (processing.current) {
        return;
      }
      if (message.type !== 'yethan-timetable-response' || !message.body) {
        return;
      }

      timetableCaptured.current = true;
      clearRecoveryTimers();
      processing.current = true;
      setStatus('loading');
      const payload = JSON.parse(message.body) as YethanTimetableResponse;
      const config = await fetchYethanPublicConfig();
      const timetable = parseYethanTimetable(payload, config?.termLessonStr);

      if (timetable.courses.length === 0) {
        throw new Error('没有识别到可展示的课程时段，请重新登录后再试。');
      }

      applyTimetable(timetable, config?.termStartDate);
      injectBridge();
      refreshNews();
      await new Promise((resolve) => setTimeout(resolve, 500));
      setStatus('success');
      Alert.alert(
        '课表同步完成',
        `已导入 ${timetable.courses.length} 个课程时段${profileProcessed.current ? '，个人身份信息已同步' : '。个人身份信息可在“我的”页面查看'}。登录凭证仍保存在本机 WebView 中。`,
        [{ text: '完成', onPress: close }],
      );
    } catch {
      processing.current = false;
      setStatus('error');
      setErrorMessage('课表同步失败，请检查登录状态和网络后重试。');
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={close}
    >
      <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>连接教务</Text>
            <Text style={styles.caption}>登录状态只保存在本机</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="关闭教务登录"
            onPress={close}
            style={styles.closeButton}
          >
            <Ionicons color={colors.ink} name="close" size={22} />
          </Pressable>
        </View>

        <View style={styles.securityNotice}>
          <Ionicons color={colors.primary} name="shield-checkmark" size={17} />
          <Text style={styles.securityText}>
            请在学校官方页面完成登录。App 不读取或上传你的账号密码。
          </Text>
        </View>

        <View style={styles.statusBar}>
          {status === 'loading' ? (
            <ActivityIndicator color={colors.primary} size="small" />
          ) : (
            <View
              style={[
                styles.statusDot,
                status === 'success' && styles.statusDotSuccess,
                status === 'error' && styles.statusDotError,
              ]}
            />
          )}
          <Text style={styles.statusText}>
            {status === 'loading'
              ? '登录后会自动读取课表，请稍候…'
              : status === 'success'
                ? '课表已同步'
                : status === 'error'
                  ? '同步未完成，可重新登录后再试'
                  : '登录成功后无需手动复制课程数据'}
          </Text>
        </View>

        {status === 'error' ? (
          <View style={styles.errorNotice}>
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        ) : null}

        <View style={styles.webViewContainer}>
          <StandardWebView
            ref={webViewRef}
            source={{ uri: COURSE_URL }}
            originWhitelist={['https://*', 'http://*']}
            injectedJavaScriptBeforeContentLoaded={injectedBridgeScript}
            injectedJavaScript={injectedBridgeScript}
            onMessage={(event) => void handleMessage(event)}
            onNavigationStateChange={(state) => {
              navigationUrl.current = state.url;
              if (isCoursePage(state.url)) {
                injectBridge();
                scheduleCaptureRecovery(state.url);
              } else {
                clearRecoveryTimers();
              }
            }}
            onLoadEnd={() => {
              setStatus((current) => (current === 'loading' ? 'ready' : current));
              injectBridge();
              setTimeout(injectBridge, 400);
              setTimeout(injectBridge, 1200);
              setTimeout(injectBridge, 2500);
              scheduleCaptureRecovery(navigationUrl.current);
            }}
            onError={() => {
              setStatus('error');
              setErrorMessage('教务页面加载失败，请检查网络连接。');
            }}
            sharedCookiesEnabled
            thirdPartyCookiesEnabled
            domStorageEnabled
            javaScriptEnabled
            cacheEnabled
            setSupportMultipleWindows={false}
            keyboardDisplayRequiresUserAction={false}
            allowsBackForwardNavigationGestures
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
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
  },
  title: {
    ...typography.heading,
  },
  caption: {
    ...typography.caption,
    marginTop: 2,
  },
  closeButton: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radius.pill,
    borderWidth: 1,
    height: 42,
    justifyContent: 'center',
    width: 42,
  },
  securityNotice: {
    alignItems: 'center',
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.md,
    marginHorizontal: spacing.xl,
    padding: spacing.md,
  },
  securityText: {
    color: colors.primaryDark,
    flex: 1,
    fontSize: 11,
    lineHeight: 17,
  },
  errorNotice: {
    backgroundColor: colors.coralSoft,
    borderRadius: radius.md,
    marginBottom: spacing.md,
    marginHorizontal: spacing.xl,
    padding: spacing.md,
  },
  errorText: {
    color: '#9B493C',
    fontSize: 11,
  },
  statusBar: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.md,
    marginHorizontal: spacing.xl,
    paddingHorizontal: spacing.sm,
  },
  statusDot: {
    backgroundColor: colors.amber,
    borderRadius: radius.pill,
    height: 7,
    width: 7,
  },
  statusDotSuccess: {
    backgroundColor: colors.success,
  },
  statusDotError: {
    backgroundColor: colors.coral,
  },
  statusText: {
    color: colors.inkMuted,
    fontSize: 10,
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
});
