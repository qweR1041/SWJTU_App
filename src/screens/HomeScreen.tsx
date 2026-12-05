import { Ionicons } from '@expo/vector-icons';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Image,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { BottomSheet } from '../components/BottomSheet';
import {
  ImageGalleryModal,
  type GalleryImage,
} from '../components/ImageGalleryModal';
import {
  AppButton,
  PageScroll,
  SectionHeader,
  Surface,
  uiStyles,
} from '../components/ui';
import { useCampus } from '../context/CampusContext';
import {
  campusPortalLinks,
  collegeLinks,
  courseReviewLinks,
  type QuickLink,
} from '../data/quickLinks';
import { TabParamList } from '../navigation/types';
import { campusService } from '../services/campusService';
import {
  defaultHomePreferences,
  homePreferences,
  type HomePreferences,
} from '../services/homePreferences';
import { isCourseActiveInWeek } from '../services/yethanTimetable';
import { colors, radius, spacing, typography } from '../theme';
import {
  getCurrentWeekday,
  getGreeting,
  getTeachingWeek,
  getTodayLabel,
} from '../utils/date';

type HomeScreenProps = BottomTabScreenProps<TabParamList, 'Home'>;
type IconName = React.ComponentProps<typeof Ionicons>['name'];

type ServiceShortcut = {
  label: string;
  caption: string;
  icon: IconName;
  background: string;
  color: string;
  destination: keyof TabParamList;
};

const shortcuts: ServiceShortcut[] = [
  {
    label: '我的课表',
    caption: '今日 3 节课',
    icon: 'calendar-clear-outline',
    background: colors.primarySoft,
    color: colors.primary,
    destination: 'Schedule',
  },
  {
    label: '校园卡',
    caption: '二维码与充值',
    icon: 'card-outline',
    background: colors.blueSoft,
    color: colors.blue,
    destination: 'Card',
  },
  {
    label: '用水服务',
    caption: '原应用直达',
    icon: 'water-outline',
    background: colors.amberSoft,
    color: colors.amber,
    destination: 'Water',
  },
  {
    label: '更多服务',
    caption: '一站式管理',
    icon: 'grid-outline',
    background: colors.coralSoft,
    color: colors.coral,
    destination: 'Profile',
  },
];

const NEWS_LIST_URL = 'https://yhxt.swjtu.edu.cn/study/news/detail';
const schoolLogo = require('../../assets/school-logo-white.png');
const logisticsContactImages: GalleryImage[] = [
  {
    source: require('../../assets/logistics-service-1.jpg'),
    title: '后勤保障部服务索引 1/4',
  },
  {
    source: require('../../assets/logistics-service-2.jpg'),
    title: '后勤保障部服务索引 2/4',
  },
  {
    source: require('../../assets/logistics-service-3.jpg'),
    title: '后勤保障部服务索引 3/4',
  },
  {
    source: require('../../assets/logistics-service-4.jpg'),
    title: '后勤保障部服务索引 4/4',
  },
];

const collegeCategories: QuickLink['category'][] = [
  '工学院系',
  '理学与生命',
  '人文社科',
  '医学体育',
  '特色学院',
];

function formatNoticeTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '最近发布';
  }

  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString('zh-CN', {
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) {
    return '昨天';
  }

  return `${date.getMonth() + 1}月${date.getDate()}日`;
}

export function HomeScreen({ navigation }: HomeScreenProps) {
  const {
    student,
    courses,
    termStartDate,
    notices,
    newsSource,
    newsSyncedAt,
    refreshNews,
  } = useCampus();
  const [refreshing, setRefreshing] = useState(false);
  const [preferences, setPreferences] = useState<HomePreferences>(
    defaultHomePreferences,
  );
  const [greetingEditorVisible, setGreetingEditorVisible] = useState(false);
  const [collegeDirectoryVisible, setCollegeDirectoryVisible] = useState(false);
  const [logisticsGalleryVisible, setLogisticsGalleryVisible] = useState(false);
  const [draftGreeting, setDraftGreeting] = useState('');
  const [draftSalutation, setDraftSalutation] = useState(
    defaultHomePreferences.salutation,
  );
  const [collegeQuery, setCollegeQuery] = useState('');
  const today = getCurrentWeekday();
  const currentWeek = getTeachingWeek(new Date(), termStartDate);
  const todayCourses = useMemo(
    () =>
      courses
        .filter(
          (course) =>
            course.weekday === today &&
            isCourseActiveInWeek(course, currentWeek),
        )
        .sort(
          (left, right) =>
            left.startTime.localeCompare(right.startTime) ||
            left.endTime.localeCompare(right.endTime),
        ),
    [courses, currentWeek, today],
  );

  useEffect(() => {
    let active = true;
    void homePreferences.load().then((loaded) => {
      if (active) {
        setPreferences(loaded);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const collegeGroups = useMemo(() => {
    const query = collegeQuery.trim().toLocaleLowerCase('zh-CN');
    return collegeCategories
      .map((category) => ({
        category,
        items: collegeLinks.filter(
          (link) =>
            link.category === category &&
            (!query || link.name.toLocaleLowerCase('zh-CN').includes(query)),
        ),
      }))
      .filter((group) => group.items.length > 0);
  }, [collegeQuery]);

  const greetingText = preferences.greeting.trim() || getGreeting();
  const salutation = preferences.salutation.trim() || '交大人';
  const greetingLine = `${greetingText}${
    /[，,！!。?？]$/.test(greetingText) ? ' ' : '，'
  }${salutation}`;

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await campusService.refreshCampusData();
      refreshNews();
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } finally {
      setRefreshing(false);
    }
  }, [refreshNews]);

  const openTab = (destination: keyof TabParamList) => {
    void Haptics.selectionAsync();
    navigation.navigate(destination);
  };

  const openNewsList = () => {
    void Linking.openURL(NEWS_LIST_URL).catch(() => {
      Alert.alert('无法打开通知页面', '请检查网络连接后重试。');
    });
  };

  const openExternalLink = (url: string, label: string) => {
    void Haptics.selectionAsync();
    void Linking.openURL(url).catch(() => {
      Alert.alert(`无法打开${label}`, '请检查网络连接或使用浏览器访问。');
    });
  };

  const openGreetingEditor = () => {
    setDraftGreeting(preferences.greeting);
    setDraftSalutation(preferences.salutation);
    setGreetingEditorVisible(true);
  };

  const saveGreetingPreferences = async () => {
    try {
      const saved = await homePreferences.save({
        greeting: draftGreeting,
        salutation: draftSalutation,
      });
      setPreferences(saved);
      setGreetingEditorVisible(false);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {
      Alert.alert('保存失败', '无法写入本地设置，请稍后重试。');
    }
  };

  const resetGreetingPreferences = () => {
    setDraftGreeting(defaultHomePreferences.greeting);
    setDraftSalutation(defaultHomePreferences.salutation);
  };

  const openNotice = (notice: (typeof notices)[number]) => {
    const buttons = notice.detailUrl
      ? [
          { text: '稍后再看', style: 'cancel' as const },
          {
            text: '查看全文',
            onPress: () => {
              void Linking.openURL(notice.detailUrl).catch(() => {
                Alert.alert('无法打开通知', '请检查网络连接后重试。');
              });
            },
          },
        ]
      : [{ text: '知道了' }];

    Alert.alert(
      notice.title,
      [
        notice.summary || '该通知暂无摘要。',
        '',
        `${notice.category} · ${formatNoticeTime(notice.publishedAt)}`,
      ].join('\n'),
      buttons,
    );
  };

  return (
    <>
      <PageScroll
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
      <View style={uiStyles.spaceBetween}>
        <View style={styles.brandRow}>
          <View style={styles.brandMark}>
            <Image source={schoolLogo} resizeMode="contain" style={styles.brandLogo} />
          </View>
          <View>
            <Text style={styles.brandName}>交大生活</Text>
            <Text style={styles.brandCaption}>CAMPUS LIFE</Text>
          </View>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="查看消息"
          onPress={openNewsList}
          style={({ pressed }) => [styles.messageButton, pressed && styles.pressed]}
        >
          <Ionicons color={colors.ink} name="notifications-outline" size={21} />
          <View style={styles.messageDot} />
        </Pressable>
      </View>

      <View style={styles.greeting}>
        <View style={styles.greetingRow}>
          <View style={styles.greetingCopy}>
            <Text style={styles.greetingTitle}>{greetingLine}</Text>
            <Text style={styles.greetingMeta}>
              {getTodayLabel()} · {student.campus}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="自定义问候语和称呼"
            hitSlop={8}
            onPress={openGreetingEditor}
            style={({ pressed }) => [
              styles.greetingEditButton,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons color={colors.primary} name="pencil-outline" size={18} />
          </Pressable>
        </View>
      </View>

      <View style={styles.shortcutGrid}>
        {shortcuts.map((item) => (
          <Pressable
            key={item.label}
            accessibilityRole="button"
            accessibilityLabel={`${item.label}，${item.caption}`}
            onPress={() => openTab(item.destination)}
            style={({ pressed }) => [styles.shortcut, pressed && styles.shortcutPressed]}
          >
            <View style={[styles.shortcutIcon, { backgroundColor: item.background }]}>
              <Ionicons color={item.color} name={item.icon} size={23} />
            </View>
            <View style={styles.shortcutCopy}>
              <Text style={styles.shortcutLabel}>{item.label}</Text>
              <Text style={styles.shortcutCaption}>
                {item.destination === 'Schedule'
                  ? `今日 ${todayCourses.length} 节课`
                  : item.caption}
              </Text>
            </View>
            <Ionicons color={colors.inkSoft} name="chevron-forward" size={16} />
          </Pressable>
        ))}
      </View>

      <SectionHeader
        title="今天的课"
        actionLabel="完整课表"
        onPress={() => openTab('Schedule')}
      />
      {todayCourses.length > 0 ? (
        <Surface style={styles.todayCoursesSurface}>
          <View style={styles.courseTableHeader}>
            <Text style={[styles.courseTableHeaderText, styles.courseTitleColumn]}>
              课程
            </Text>
            <Text style={[styles.courseTableHeaderText, styles.courseTimeColumn]}>
              时间
            </Text>
            <Text style={[styles.courseTableHeaderText, styles.courseTeacherColumn]}>
              教师
            </Text>
            <Text style={[styles.courseTableHeaderText, styles.courseLocationColumn]}>
              地点
            </Text>
          </View>
          {todayCourses.map((course, index) => (
            <View
              key={`${course.id}-${course.startTime}`}
              style={[
                styles.courseTableRow,
                index < todayCourses.length - 1 && styles.courseTableRowBorder,
              ]}
            >
              <View style={[styles.courseTitleColumn, styles.courseTitleCell]}>
                <View
                  style={[
                    styles.courseAccent,
                    { backgroundColor: course.accent || colors.primary },
                  ]}
                />
                <Text numberOfLines={2} style={styles.courseName}>
                  {course.title || '课程名称待定'}
                </Text>
              </View>
              <View style={styles.courseTimeColumn}>
                <Text style={styles.courseTimeText}>{course.startTime}</Text>
                <Text style={styles.courseEndText}>{course.endTime}</Text>
              </View>
              <Text
                numberOfLines={2}
                style={[styles.courseTableText, styles.courseTeacherColumn]}
              >
                {course.teacher || '教师待定'}
              </Text>
              <Text
                numberOfLines={2}
                style={[styles.courseTableText, styles.courseLocationColumn]}
              >
                {course.location || '地点待定'}
              </Text>
            </View>
          ))}
        </Surface>
      ) : (
        <Surface style={styles.emptyCourse}>
          <Ionicons color={colors.primary} name="cafe-outline" size={24} />
          <View style={styles.emptyCourseCopy}>
            <Text style={styles.emptyCourseTitle}>今天没有课程</Text>
            <Text style={styles.emptyCourseCaption}>给自己留一点自由安排的时间</Text>
          </View>
        </Surface>
      )}

      <SectionHeader
        title="快捷链接"
        actionLabel="全部学院"
        onPress={() => {
          setCollegeQuery('');
          setCollegeDirectoryVisible(true);
        }}
      />
      <Surface style={styles.quickLinksSurface}>
        {courseReviewLinks.map((link, index) => (
          <Pressable
            key={link.name}
            accessibilityRole="link"
            accessibilityLabel={`${link.name}，${link.caption}`}
            onPress={() => openExternalLink(link.url, link.name)}
            style={({ pressed }) => [
              styles.quickLinkRow,
              index < courseReviewLinks.length && styles.quickLinkRowBorder,
              pressed && styles.quickLinkRowPressed,
            ]}
          >
            <View style={[styles.quickLinkIcon, styles.quickLinkIconBlue]}>
              <Ionicons color={colors.blue} name={link.icon} size={21} />
            </View>
            <View style={styles.quickLinkCopy}>
              <Text style={styles.quickLinkTitle}>{link.name}</Text>
              <Text style={styles.quickLinkCaption}>{link.caption}</Text>
            </View>
            <Ionicons color={colors.inkSoft} name="open-outline" size={17} />
          </Pressable>
        ))}
        {campusPortalLinks.map((link, index) => (
          <Pressable
            key={link.name}
            accessibilityRole="link"
            accessibilityLabel={`${link.name}，${link.caption}`}
            onPress={() => openExternalLink(link.url, link.name)}
            style={({ pressed }) => [
              styles.quickLinkRow,
              styles.quickLinkRowBorder,
              pressed && styles.quickLinkRowPressed,
            ]}
          >
            <View
              style={[
                styles.quickLinkIcon,
                index === 0
                  ? styles.quickLinkIconGreen
                  : styles.quickLinkIconAmber,
              ]}
            >
              <Ionicons
                color={index === 0 ? colors.primary : colors.amber}
                name={link.icon}
                size={20}
              />
            </View>
            <View style={styles.quickLinkCopy}>
              <Text style={styles.quickLinkTitle}>{link.name}</Text>
              <Text style={styles.quickLinkCaption}>{link.caption}</Text>
            </View>
            <Ionicons color={colors.inkSoft} name="open-outline" size={17} />
          </Pressable>
        ))}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="后勤保障部电话"
          onPress={() => setLogisticsGalleryVisible(true)}
          style={({ pressed }) => [
            styles.quickLinkRow,
            styles.quickLinkRowBorder,
            pressed && styles.quickLinkRowPressed,
          ]}
        >
          <View style={[styles.quickLinkIcon, styles.quickLinkIconAmber]}>
            <Ionicons color={colors.amber} name="call-outline" size={20} />
          </View>
          <View style={styles.quickLinkCopy}>
            <Text style={styles.quickLinkTitle}>后勤保障部电话</Text>
            <Text style={styles.quickLinkCaption}>
              餐饮、报修、生活、场馆等服务电话
            </Text>
          </View>
          <Ionicons color={colors.inkSoft} name="images-outline" size={17} />
        </Pressable>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel="交大校园指南"
          onPress={() =>
            openExternalLink('https://wiki.swjtu.top/zh-CN/', '交大校园指南')
          }
          style={({ pressed }) => [
            styles.quickLinkRow,
            styles.quickLinkRowBorder,
            pressed && styles.quickLinkRowPressed,
          ]}
        >
          <View style={[styles.quickLinkIcon, styles.quickLinkIconBlue]}>
            <Ionicons color={colors.blue} name="compass-outline" size={20} />
          </View>
          <View style={styles.quickLinkCopy}>
            <Text style={styles.quickLinkTitle}>交大校园指南</Text>
            <Text style={styles.quickLinkCaption}>校园生活、学习与服务信息</Text>
          </View>
          <Ionicons color={colors.inkSoft} name="open-outline" size={17} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`学院官网导航，共 ${collegeLinks.length} 个学院`}
          onPress={() => {
            setCollegeQuery('');
            setCollegeDirectoryVisible(true);
          }}
          style={({ pressed }) => [
            styles.quickLinkRow,
            pressed && styles.quickLinkRowPressed,
          ]}
        >
          <View style={[styles.quickLinkIcon, styles.quickLinkIconGreen]}>
            <Ionicons color={colors.primary} name="school-outline" size={21} />
          </View>
          <View style={styles.quickLinkCopy}>
            <Text style={styles.quickLinkTitle}>学院官网</Text>
            <Text style={styles.quickLinkCaption}>
              汇总 {collegeLinks.length} 个官方学院入口
            </Text>
          </View>
          <Ionicons color={colors.inkSoft} name="chevron-forward" size={17} />
        </Pressable>
      </Surface>

      <SectionHeader title="校园通知" actionLabel="全部" onPress={openNewsList} />
      <Surface style={styles.noticeSurface}>
        {notices.slice(0, 3).map((notice, index) => (
          <Pressable
            key={notice.id}
            accessibilityRole="button"
            accessibilityLabel={notice.title}
            onPress={() => openNotice(notice)}
            style={({ pressed }) => [
              styles.noticeRow,
              index < notices.length - 1 && styles.noticeRowBorder,
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.noticeDot} />
            <View style={styles.noticeCopy}>
              <Text numberOfLines={2} style={styles.noticeTitle}>
                {notice.title}
              </Text>
              <Text style={styles.noticeMeta}>
                {notice.category} · {formatNoticeTime(notice.publishedAt)}
              </Text>
            </View>
            <Ionicons color={colors.inkSoft} name="chevron-forward" size={16} />
          </Pressable>
        ))}
        {notices.length === 0 ? (
          <Text style={styles.noticeEmpty}>暂无校园通知</Text>
        ) : null}
      </Surface>
      <Text style={styles.newsSyncHint}>
        {newsSource === 'yethan'
          ? `教务通知已同步${newsSyncedAt ? ` · ${new Date(newsSyncedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}` : ''}`
          : '正在获取教务通知…'}
      </Text>
      <Text style={styles.demoHint}>当前为原型演示数据，下拉可刷新</Text>
      </PageScroll>

      <BottomSheet
        visible={greetingEditorVisible}
        title="自定义问候语"
        description="设置只保存在当前设备，可随时恢复默认。"
        onClose={() => setGreetingEditorVisible(false)}
        footer={
          <View style={styles.sheetActions}>
            <AppButton
              label="恢复默认"
              onPress={resetGreetingPreferences}
              variant="secondary"
              style={styles.sheetActionButton}
            />
            <AppButton
              label="保存"
              onPress={() => void saveGreetingPreferences()}
              style={styles.sheetActionButton}
            />
          </View>
        }
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          style={styles.greetingFormScroll}
        >
          <View style={styles.formField}>
            <Text style={styles.formLabel}>问候语</Text>
            <TextInput
              accessibilityLabel="自定义问候语"
              autoCapitalize="none"
              maxLength={24}
              onChangeText={setDraftGreeting}
              placeholder={`留空则自动使用“${getGreeting()}”`}
              placeholderTextColor={colors.inkSoft}
              returnKeyType="next"
              selectionColor={colors.primary}
              style={styles.textInput}
              value={draftGreeting}
            />
            <Text style={styles.formHint}>例如：今天也要元气满满、下课后见</Text>
          </View>

          <View style={styles.formField}>
            <Text style={styles.formLabel}>称呼</Text>
            <TextInput
              accessibilityLabel="自定义称呼"
              autoCapitalize="none"
              maxLength={16}
              onChangeText={setDraftSalutation}
              placeholder="交大人"
              placeholderTextColor={colors.inkSoft}
              returnKeyType="done"
              selectionColor={colors.primary}
              style={styles.textInput}
              value={draftSalutation}
            />
          </View>

          <View style={styles.greetingPreview}>
            <Text style={styles.greetingPreviewLabel}>效果预览</Text>
            <Text style={styles.greetingPreviewText}>
              {(draftGreeting.trim() || getGreeting())}
              {/[，,！!。?？]$/.test(draftGreeting.trim() || getGreeting())
                ? ' '
                : '，'}
              {draftSalutation.trim() || '交大人'}
            </Text>
          </View>
        </ScrollView>
      </BottomSheet>

      <BottomSheet
        visible={collegeDirectoryVisible}
        title="学院官网"
        description={`来自西南交大官网的 ${collegeLinks.length} 个官方入口`}
        onClose={() => setCollegeDirectoryVisible(false)}
      >
        <View style={styles.collegeSearch}>
          <Ionicons color={colors.inkSoft} name="search-outline" size={18} />
          <TextInput
            accessibilityLabel="搜索学院"
            autoCapitalize="none"
            onChangeText={setCollegeQuery}
            placeholder="搜索学院名称"
            placeholderTextColor={colors.inkSoft}
            returnKeyType="search"
            selectionColor={colors.primary}
            style={styles.collegeSearchInput}
            value={collegeQuery}
          />
        </View>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          style={styles.collegeList}
        >
          {collegeGroups.map((group) => (
            <View key={group.category} style={styles.collegeGroup}>
              <Text style={styles.collegeGroupTitle}>{group.category}</Text>
              {group.items.map((link, index) => (
                <Pressable
                  key={link.name}
                  accessibilityRole="link"
                  accessibilityLabel={`打开${link.name}官网`}
                  onPress={() => openExternalLink(link.url, link.name)}
                  style={({ pressed }) => [
                    styles.collegeRow,
                    index < group.items.length - 1 && styles.collegeRowBorder,
                    pressed && styles.collegeRowPressed,
                  ]}
                >
                  <View style={styles.collegeIcon}>
                    <Ionicons color={colors.primary} name="school-outline" size={17} />
                  </View>
                  <Text style={styles.collegeName}>{link.name}</Text>
                  <Ionicons color={colors.inkSoft} name="open-outline" size={16} />
                </Pressable>
              ))}
            </View>
          ))}
          {collegeGroups.length === 0 ? (
            <Text style={styles.collegeEmpty}>没有找到匹配的学院</Text>
          ) : null}
        </ScrollView>
      </BottomSheet>

      <ImageGalleryModal
        images={logisticsContactImages}
        initialIndex={0}
        onClose={() => setLogisticsGalleryVisible(false)}
        visible={logisticsGalleryVisible}
      />
    </>
  );
}

const styles = StyleSheet.create({
  brandRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.md,
  },
  brandMark: {
    alignItems: 'center',
    backgroundColor: colors.primaryDark,
    borderRadius: 12,
    height: 42,
    justifyContent: 'center',
    overflow: 'hidden',
    width: 42,
  },
  brandLogo: {
    height: 38,
    opacity: 0.95,
    width: 36,
  },
  brandName: {
    color: colors.ink,
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  brandCaption: {
    color: colors.inkSoft,
    fontSize: 8,
    fontWeight: '700',
    letterSpacing: 1.7,
    marginTop: 1,
  },
  messageButton: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radius.pill,
    borderWidth: 1,
    height: 43,
    justifyContent: 'center',
    position: 'relative',
    width: 43,
  },
  messageDot: {
    backgroundColor: colors.coral,
    borderColor: colors.surface,
    borderRadius: radius.pill,
    borderWidth: 2,
    height: 9,
    position: 'absolute',
    right: 9,
    top: 8,
    width: 9,
  },
  greeting: {
    marginBottom: spacing.xl,
    marginTop: spacing.xxxl,
  },
  greetingRow: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: spacing.md,
  },
  greetingCopy: {
    flex: 1,
  },
  greetingTitle: {
    ...typography.title,
  },
  greetingMeta: {
    ...typography.caption,
    fontSize: 14,
    marginTop: spacing.sm,
  },
  greetingEditButton: {
    alignItems: 'center',
    backgroundColor: colors.primarySoft,
    borderRadius: radius.pill,
    height: 36,
    justifyContent: 'center',
    marginTop: 2,
    width: 36,
  },
  hero: {
    borderRadius: radius.xl,
    minHeight: 218,
    overflow: 'hidden',
    padding: spacing.xl,
    position: 'relative',
  },
  heroOrbLarge: {
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: 150,
    height: 220,
    position: 'absolute',
    right: -70,
    top: -70,
    width: 220,
  },
  heroOrbSmall: {
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 80,
    borderWidth: 22,
    bottom: -75,
    height: 160,
    left: -45,
    position: 'absolute',
    width: 160,
  },
  heroTop: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  balanceLabel: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 12,
    fontWeight: '600',
    marginTop: spacing.xxl,
  },
  balanceRow: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    marginTop: spacing.xs,
  },
  currency: {
    color: colors.white,
    fontSize: 20,
    fontWeight: '700',
    marginRight: 4,
    marginTop: 8,
  },
  balance: {
    color: colors.white,
    fontSize: 42,
    fontWeight: '800',
    letterSpacing: -1.4,
  },
  heroBottom: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 'auto',
    paddingTop: spacing.lg,
  },
  cardNumber: {
    color: 'rgba(255,255,255,0.65)',
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.7,
  },
  heroAction: {
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: radius.pill,
    flexDirection: 'row',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  heroActionLabel: {
    color: colors.primaryDark,
    fontSize: 12,
    fontWeight: '800',
  },
  shortcutGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    marginTop: spacing.lg,
  },
  shortcut: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: 'rgba(227,234,238,0.8)',
    borderRadius: radius.lg,
    borderWidth: 1,
    flexBasis: '47%',
    flexDirection: 'row',
    flexGrow: 1,
    gap: spacing.md,
    minHeight: 76,
    padding: spacing.md,
  },
  shortcutPressed: {
    backgroundColor: '#F8FAFB',
    transform: [{ scale: 0.99 }],
  },
  shortcutIcon: {
    alignItems: 'center',
    borderRadius: radius.md,
    height: 43,
    justifyContent: 'center',
    width: 43,
  },
  shortcutCopy: {
    flex: 1,
  },
  shortcutLabel: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: '700',
  },
  shortcutCaption: {
    color: colors.inkSoft,
    fontSize: 10,
    marginTop: 3,
  },
  quickLinksSurface: {
    overflow: 'hidden',
    paddingVertical: 0,
  },
  quickLinkRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.md,
    minHeight: 72,
    paddingHorizontal: spacing.lg,
  },
  quickLinkRowBorder: {
    borderBottomColor: colors.line,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  quickLinkRowPressed: {
    backgroundColor: '#F8FAFB',
  },
  quickLinkIcon: {
    alignItems: 'center',
    borderRadius: radius.md,
    height: 40,
    justifyContent: 'center',
    width: 40,
  },
  quickLinkIconBlue: {
    backgroundColor: colors.blueSoft,
  },
  quickLinkIconGreen: {
    backgroundColor: colors.primarySoft,
  },
  quickLinkIconAmber: {
    backgroundColor: colors.amberSoft,
  },
  quickLinkCopy: {
    flex: 1,
  },
  quickLinkTitle: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: '800',
  },
  quickLinkCaption: {
    color: colors.inkMuted,
    fontSize: 10,
    lineHeight: 15,
    marginTop: 4,
  },
  todayCoursesSurface: {
    overflow: 'hidden',
    paddingHorizontal: 0,
    paddingVertical: 0,
  },
  courseTableHeader: {
    alignItems: 'center',
    backgroundColor: colors.surfaceMuted,
    borderBottomColor: colors.line,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    minHeight: 38,
    paddingHorizontal: spacing.md,
  },
  courseTableHeaderText: {
    color: colors.inkSoft,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  courseTableRow: {
    alignItems: 'center',
    flexDirection: 'row',
    minHeight: 62,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  courseTableRowBorder: {
    borderBottomColor: colors.line,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  courseTitleColumn: {
    flex: 1.45,
    paddingRight: spacing.sm,
  },
  courseTimeColumn: {
    flex: 0.82,
    paddingRight: spacing.xs,
  },
  courseTeacherColumn: {
    flex: 0.9,
    paddingRight: spacing.xs,
  },
  courseLocationColumn: {
    flex: 1,
  },
  courseTitleCell: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  courseAccent: {
    borderRadius: radius.pill,
    height: 30,
    marginRight: spacing.sm,
    width: 3,
  },
  courseName: {
    color: colors.ink,
    flex: 1,
    fontSize: 12,
    fontWeight: '800',
    lineHeight: 17,
  },
  courseTimeText: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: '800',
    lineHeight: 16,
  },
  courseEndText: {
    color: colors.inkSoft,
    fontSize: 9,
    lineHeight: 14,
    marginTop: 1,
  },
  courseTableText: {
    color: colors.inkMuted,
    fontSize: 10,
    lineHeight: 15,
  },
  emptyCourse: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.lg,
  },
  emptyCourseCopy: {
    flex: 1,
  },
  emptyCourseTitle: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: '700',
  },
  emptyCourseCaption: {
    color: colors.inkMuted,
    fontSize: 12,
    marginTop: 4,
  },
  waterCard: {
    gap: spacing.xl,
  },
  waterIcon: {
    alignItems: 'center',
    backgroundColor: colors.blueSoft,
    borderRadius: radius.md,
    height: 42,
    justifyContent: 'center',
    marginRight: spacing.md,
    width: 42,
  },
  waterTitle: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: '700',
  },
  waterRoom: {
    color: colors.inkMuted,
    fontSize: 11,
    marginTop: 3,
  },
  waterStats: {
    alignItems: 'center',
    backgroundColor: '#F7FAFB',
    borderRadius: radius.md,
    flexDirection: 'row',
    paddingVertical: spacing.md,
  },
  waterStat: {
    alignItems: 'center',
    flex: 1,
  },
  waterStatLine: {
    backgroundColor: colors.line,
    height: 25,
    width: 1,
  },
  waterValue: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: '800',
  },
  waterGood: {
    color: colors.success,
  },
  waterCaption: {
    color: colors.inkSoft,
    fontSize: 10,
    marginTop: 3,
  },
  noticeSurface: {
    paddingVertical: 2,
  },
  noticeRow: {
    alignItems: 'center',
    flexDirection: 'row',
    minHeight: 74,
  },
  noticeRowBorder: {
    borderBottomColor: colors.line,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  noticeDot: {
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    height: 7,
    marginRight: spacing.md,
    width: 7,
  },
  noticeCopy: {
    flex: 1,
  },
  noticeTitle: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
  noticeMeta: {
    color: colors.inkSoft,
    fontSize: 10,
    marginTop: 4,
  },
  noticeEmpty: {
    color: colors.inkMuted,
    fontSize: 12,
    paddingVertical: spacing.xl,
    textAlign: 'center',
  },
  newsSyncHint: {
    color: colors.inkSoft,
    fontSize: 9,
    marginTop: spacing.sm,
    textAlign: 'right',
  },
  demoHint: {
    color: colors.inkSoft,
    fontSize: 10,
    marginTop: spacing.xl,
    textAlign: 'center',
  },
  formField: {
    marginBottom: spacing.xl,
  },
  greetingFormScroll: {
    maxHeight: 360,
  },
  formLabel: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: '700',
    marginBottom: spacing.sm,
  },
  textInput: {
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.line,
    borderRadius: radius.md,
    borderWidth: 1,
    color: colors.ink,
    fontSize: 15,
    height: 50,
    paddingHorizontal: spacing.lg,
  },
  formHint: {
    color: colors.inkSoft,
    fontSize: 10,
    marginTop: spacing.sm,
  },
  greetingPreview: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    padding: spacing.lg,
  },
  greetingPreviewLabel: {
    color: colors.primaryDark,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  greetingPreviewText: {
    color: colors.primaryDark,
    fontSize: 18,
    fontWeight: '800',
    marginTop: spacing.sm,
  },
  sheetActions: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  sheetActionButton: {
    flex: 1,
  },
  collegeSearch: {
    alignItems: 'center',
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.line,
    borderRadius: radius.md,
    borderWidth: 1,
    flexDirection: 'row',
    gap: spacing.sm,
    height: 46,
    paddingHorizontal: spacing.md,
  },
  collegeSearchInput: {
    color: colors.ink,
    flex: 1,
    fontSize: 14,
    height: '100%',
  },
  collegeList: {
    marginTop: spacing.lg,
    maxHeight: 420,
  },
  collegeGroup: {
    marginBottom: spacing.xl,
  },
  collegeGroupTitle: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginBottom: spacing.sm,
  },
  collegeRow: {
    alignItems: 'center',
    flexDirection: 'row',
    minHeight: 58,
  },
  collegeRowBorder: {
    borderBottomColor: colors.line,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  collegeRowPressed: {
    opacity: 0.58,
  },
  collegeIcon: {
    alignItems: 'center',
    backgroundColor: colors.primarySoft,
    borderRadius: 10,
    height: 34,
    justifyContent: 'center',
    marginRight: spacing.md,
    width: 34,
  },
  collegeName: {
    color: colors.ink,
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  collegeEmpty: {
    color: colors.inkMuted,
    fontSize: 13,
    paddingVertical: spacing.xxxl,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.65,
  },
});
