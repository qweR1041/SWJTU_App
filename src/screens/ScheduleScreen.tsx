import DateTimePicker, {
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { BottomSheet } from '../components/BottomSheet';
import {
  AppButton,
  PageHeader,
  PageScroll,
  SectionHeader,
  Surface,
  Tag,
} from '../components/ui';
import { YethanLoginModal } from '../components/YethanLoginModal';
import { useCampus } from '../context/CampusContext';
import { TabParamList } from '../navigation/types';
import {
  AgendaItem,
  agendaStore,
  getLocalDateKey,
} from '../services/agendaStore';
import {
  CalendarPermissionError,
  CalendarUnavailableError,
  removeAgendaFromCalendar,
  syncAgendaToCalendar,
} from '../services/calendarSync';
import {
  getConflictPeriodRange,
  getCourseConflictGroups,
  layoutCoursesWithoutOverlap,
} from '../services/courseConflicts';
import { isCourseActiveInWeek, parseLessonTimes } from '../services/yethanTimetable';
import { colors, radius, spacing, typography } from '../theme';
import { Course } from '../types';
import {
  getCurrentWeekday,
  getTeachingWeek,
  getTodayLabel,
  getWeekDates,
} from '../utils/date';

type ScheduleScreenProps = BottomTabScreenProps<TabParamList, 'Schedule'>;

const TIME_COLUMN_WIDTH = 38;
const PERIOD_ROW_HEIGHT = 62;
const PAGE_HORIZONTAL_PADDING = 40;
const MIN_TEACHING_WEEK = 1;
const DEFAULT_MAX_TEACHING_WEEK = 20;
const lessonTimes = parseLessonTimes();
const weekdayLabels: Record<number, string> = {
  1: '周一',
  2: '周二',
  3: '周三',
  4: '周四',
  5: '周五',
  6: '周六',
  7: '周日',
};

function getPeriodBounds(course: Course): [number, number] {
  const start = course.startPeriod ?? 1;
  const end = course.endPeriod ?? start;
  return [Math.max(1, start), Math.min(lessonTimes.length, Math.max(start, end))];
}

function formatWeeks(course: Course) {
  if (!course.weeks || course.weeks.length === 0) {
    return '全学期';
  }

  const ranges: string[] = [];
  let rangeStart = course.weeks[0];
  let previous = course.weeks[0];

  if (rangeStart === undefined || previous === undefined) {
    return '全学期';
  }

  for (let index = 1; index <= course.weeks.length; index += 1) {
    const current = course.weeks[index];
    if (current !== undefined && current === previous + 1) {
      previous = current;
      continue;
    }

    ranges.push(rangeStart === previous ? `${rangeStart}` : `${rangeStart}-${previous}`);
    if (current !== undefined) {
      rangeStart = current;
      previous = current;
    }
  }

  return `${ranges.join(',')}周`;
}

function getWeekAnchor(currentTeachingWeek: number, selectedWeek: number) {
  const today = new Date();
  const weekday = getCurrentWeekday(today);
  const monday = new Date(today);
  monday.setHours(12, 0, 0, 0);
  monday.setDate(
    today.getDate() - (weekday - 1) + (selectedWeek - currentTeachingWeek) * 7,
  );
  return monday;
}

function formatWeekMonthRange(monday: Date) {
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const startMonth = monday.getMonth() + 1;
  const endMonth = sunday.getMonth() + 1;
  if (startMonth === endMonth) {
    return `${startMonth}月${monday.getDate()}日 - ${sunday.getDate()}日`;
  }
  return `${startMonth}月${monday.getDate()}日 - ${endMonth}月${sunday.getDate()}日`;
}

function formatTime(date: Date) {
  return `${String(date.getHours()).padStart(2, '0')}:${String(
    date.getMinutes(),
  ).padStart(2, '0')}`;
}

function createInitialAgendaTime() {
  const date = new Date();
  date.setSeconds(0, 0);
  const roundedMinutes = Math.ceil((date.getMinutes() + 1) / 5) * 5;
  date.setMinutes(roundedMinutes);
  return date;
}

export function ScheduleScreen({ navigation }: ScheduleScreenProps) {
  const {
    courses,
    timetableSource,
    timetableSyncedAt,
    termName,
    termStartDate,
  } = useCampus();
  const { width: windowWidth } = useWindowDimensions();
  const [loginVisible, setLoginVisible] = useState(false);
  const currentDate = new Date();
  const currentTeachingWeek = getTeachingWeek(currentDate, termStartDate);
  const maxTeachingWeek = useMemo(() => {
    const courseWeeks = courses.flatMap((course) => course.weeks ?? []);
    return Math.max(
      DEFAULT_MAX_TEACHING_WEEK,
      currentTeachingWeek,
      ...courseWeeks,
    );
  }, [courses, currentTeachingWeek]);
  const [selectedWeek, setSelectedWeek] = useState(currentTeachingWeek);
  const weekTranslateX = useRef(new Animated.Value(0)).current;
  const todayKey = getLocalDateKey();
  const [agendaItems, setAgendaItems] = useState<AgendaItem[]>([]);
  const [agendaEditorVisible, setAgendaEditorVisible] = useState(false);
  const [agendaTitle, setAgendaTitle] = useState('');
  const [agendaTime, setAgendaTime] = useState(createInitialAgendaTime);
  const [timePickerVisible, setTimePickerVisible] = useState(false);
  const [syncToCalendar, setSyncToCalendar] = useState(true);
  const [calendarSyncingId, setCalendarSyncingId] = useState<string | null>(null);
  const agendaItemsRef = useRef<AgendaItem[]>([]);

  const tableViewportWidth =
    Math.min(windowWidth, 560) - PAGE_HORIZONTAL_PADDING;
  const dayColumnWidth = Math.max(
    38,
    (tableViewportWidth - TIME_COLUMN_WIDTH) / 7,
  );
  const tableWidth = TIME_COLUMN_WIDTH + dayColumnWidth * 7;

  useEffect(() => {
    setSelectedWeek(currentTeachingWeek);
  }, [currentTeachingWeek, termStartDate]);

  useEffect(() => {
    let active = true;
    void agendaStore.load().then((items) => {
      if (active) {
        setAgendaItems(items);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const selectedMonday = getWeekAnchor(currentTeachingWeek, selectedWeek);
  const weekDays = getWeekDates(selectedMonday, currentDate);
  const weeklyCourses = useMemo(
    () =>
      courses.filter(
        (course) =>
          course.weekday >= 1 &&
          course.weekday <= 7 &&
          isCourseActiveInWeek(course, selectedWeek),
      ),
    [courses, selectedWeek],
  );
  const conflictGroups = useMemo(
    () => getCourseConflictGroups(weeklyCourses),
    [weeklyCourses],
  );
  const conflictCourseIds = useMemo(
    () =>
      new Set(
        conflictGroups.flatMap((group) => group.map((course) => course.id)),
      ),
    [conflictGroups],
  );
  const todayAgenda = useMemo(
    () =>
      agendaItems
        .filter((item) => item.date === todayKey)
        .sort((left, right) => left.time.localeCompare(right.time)),
    [agendaItems, todayKey],
  );

  const changeWeek = (delta: number) => {
    setSelectedWeek((current) =>
      Math.min(maxTeachingWeek, Math.max(MIN_TEACHING_WEEK, current + delta)),
    );
    void Haptics.selectionAsync();
  };

  const weekSwipeResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gesture) =>
          Math.abs(gesture.dx) > 12 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.4,
        onMoveShouldSetPanResponderCapture: (_, gesture) =>
          Math.abs(gesture.dx) > 12 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.4,
        onPanResponderMove: (_, gesture) => {
          weekTranslateX.setValue(Math.max(-72, Math.min(72, gesture.dx)));
        },
        onPanResponderRelease: (_, gesture) => {
          if (Math.abs(gesture.dx) >= 52) {
            changeWeek(gesture.dx < 0 ? 1 : -1);
          }
          Animated.spring(weekTranslateX, {
            toValue: 0,
            useNativeDriver: true,
            speed: 22,
            bounciness: 3,
          }).start();
        },
        onPanResponderTerminate: () => {
          Animated.spring(weekTranslateX, {
            toValue: 0,
            useNativeDriver: true,
          }).start();
        },
        onPanResponderTerminationRequest: () => false,
      }),
    [maxTeachingWeek, weekTranslateX],
  );

  const showCourseDetail = (course: Course) => {
    Alert.alert(
      course.title,
      [
        `${formatWeeks(course)} · ${course.startTime}-${course.endTime}`,
        `${course.location}${course.campus ? ` · ${course.campus}` : ''}`,
        `教师：${course.teacher}`,
      ].join('\n'),
    );
  };

  const persistAgenda = (nextItems: AgendaItem[]) => {
    const sorted = [...nextItems].sort((left, right) =>
      `${left.date} ${left.time}`.localeCompare(`${right.date} ${right.time}`),
    );
    agendaItemsRef.current = sorted;
    setAgendaItems(sorted);
    void agendaStore.save(sorted).catch(() => {
      Alert.alert('保存失败', '日程无法写入本地存储，请稍后重试。');
    });
  };

  const openAgendaEditor = () => {
    setAgendaTitle('');
    setAgendaTime(createInitialAgendaTime());
    setTimePickerVisible(false);
    setSyncToCalendar(true);
    setAgendaEditorVisible(true);
  };

  const syncCalendarItem = async (item: AgendaItem) => {
    if (calendarSyncingId) {
      return;
    }
    setCalendarSyncingId(item.id);
    try {
      const eventId = await syncAgendaToCalendar(item);
      const nextItems = agendaItemsRef.current.map((agendaItem) =>
        agendaItem.id === item.id
          ? { ...agendaItem, calendarEventId: eventId }
          : agendaItem,
      );
      agendaItemsRef.current = nextItems;
      setAgendaItems(nextItems);
      await agendaStore.save(nextItems);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert('已同步到手机日历', '将在事项开始前 5 分钟提醒。');
    } catch (error) {
      if (error instanceof CalendarPermissionError) {
        Alert.alert(
          '需要日历权限',
          '请允许“交大生活”访问日历，才能创建提醒。',
        );
      } else if (error instanceof CalendarUnavailableError) {
        Alert.alert(
          '没有可写日历',
          '请先在手机日历中添加一个本地日历或已登录的邮箱日历。',
        );
      } else {
        Alert.alert('同步失败', '无法创建日历事件，请检查系统日历后重试。');
      }
    } finally {
      setCalendarSyncingId(null);
    }
  };

  agendaItemsRef.current = agendaItems;

  const addAgendaItem = async () => {
    const title = agendaTitle.trim();
    if (!title) {
      Alert.alert('请输入待办内容', '待办事项不能为空。');
      return;
    }

    const item: AgendaItem = {
      id: `agenda-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      date: todayKey,
      title,
      time: formatTime(agendaTime),
      completed: false,
      createdAt: new Date().toISOString(),
    };
    const nextItems = [...agendaItems, item];
    persistAgenda(nextItems);
    setAgendaEditorVisible(false);
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    if (syncToCalendar) {
      void syncCalendarItem(item);
    }
  };

  const toggleAgendaItem = (item: AgendaItem) => {
    const nextItems = agendaItems.map((agendaItem) =>
      agendaItem.id === item.id
        ? { ...agendaItem, completed: !agendaItem.completed }
        : agendaItem,
    );
    agendaItemsRef.current = nextItems;
    persistAgenda(nextItems);
    void Haptics.selectionAsync();
  };

  const deleteAgendaItem = (item: AgendaItem) => {
    Alert.alert('删除待办', `确定删除“${item.title}”吗？`, [
      { text: '取消', style: 'cancel' },
      {
        text: '删除',
        style: 'destructive',
        onPress: () => {
          const nextItems = agendaItems.filter(
            (agendaItem) => agendaItem.id !== item.id,
          );
          agendaItemsRef.current = nextItems;
          persistAgenda(nextItems);
          void removeAgendaFromCalendar(item.calendarEventId);
        },
      },
    ]);
  };

  const onTimePickerChange = (event: DateTimePickerEvent, date?: Date) => {
    if (Platform.OS !== 'ios') {
      setTimePickerVisible(false);
    }
    if (event.type === 'set' && date) {
      setAgendaTime(date);
    }
  };

  return (
    <>
      <PageScroll>
        <PageHeader
          eyebrow={`${termName} · 第 ${selectedWeek} 教学周`}
          title="课程表"
          description="整周课程直接展示，左右滑动课表可切换周次。"
          action={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="登录教务并同步课表"
              onPress={() => setLoginVisible(true)}
              style={({ pressed }) => [styles.importButton, pressed && styles.pressed]}
            >
              <Ionicons color={colors.primary} name="sync-outline" size={18} />
              <Text style={styles.importLabel}>同步</Text>
            </Pressable>
          }
        />

        <View style={styles.weekToolbar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="查看上一周"
            disabled={selectedWeek <= MIN_TEACHING_WEEK}
            onPress={() => changeWeek(-1)}
            style={({ pressed }) => [
              styles.weekArrow,
              selectedWeek <= MIN_TEACHING_WEEK && styles.weekArrowDisabled,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons color={colors.ink} name="chevron-back" size={20} />
          </Pressable>
          <View style={styles.weekToolbarCopy}>
            <View style={styles.weekTitleRow}>
              <Text style={styles.weekTitle}>第 {selectedWeek} 周</Text>
              {selectedWeek === currentTeachingWeek ? (
                <Tag label="本周" tone="green" />
              ) : null}
            </View>
            <Text style={styles.weekRange}>
              {formatWeekMonthRange(selectedMonday)} · {getTodayLabel(currentDate)}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="查看下一周"
            disabled={selectedWeek >= maxTeachingWeek}
            onPress={() => changeWeek(1)}
            style={({ pressed }) => [
              styles.weekArrow,
              selectedWeek >= maxTeachingWeek && styles.weekArrowDisabled,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons color={colors.ink} name="chevron-forward" size={20} />
          </Pressable>
        </View>

        <Animated.View
          {...weekSwipeResponder.panHandlers}
          style={[
            styles.timetableSurface,
            {
              transform: [{ translateX: weekTranslateX }],
              width: tableWidth,
            },
          ]}
        >
          <View style={styles.dayHeaderRow}>
            <View style={styles.monthHeader}>
              <Text style={styles.monthNumber}>{selectedMonday.getMonth() + 1}</Text>
              <Text style={styles.monthLabel}>月</Text>
            </View>
            {weekDays.map((day) => (
              <View
                key={day.weekday}
                style={[
                  styles.dayHeader,
                  { width: dayColumnWidth },
                  day.isToday && styles.dayHeaderToday,
                ]}
              >
                <Text
                  style={[
                    styles.dayHeaderLabel,
                    day.isToday && styles.dayHeaderTextToday,
                  ]}
                >
                  {day.dayLabel}
                </Text>
                <Text
                  style={[
                    styles.dayHeaderDate,
                    day.isToday && styles.dayHeaderTextToday,
                  ]}
                >
                  {day.dateLabel}
                </Text>
              </View>
            ))}
          </View>

          <View
            style={[
              styles.tableBody,
              { height: lessonTimes.length * PERIOD_ROW_HEIGHT },
            ]}
          >
            {lessonTimes.map(([startTime, endTime], index) => (
              <View
                key={`${startTime}-${index}`}
                style={[
                  styles.periodRow,
                  {
                    height: PERIOD_ROW_HEIGHT,
                    top: index * PERIOD_ROW_HEIGHT,
                  },
                ]}
              >
                <View style={styles.timeCell}>
                  <Text style={styles.periodNumber}>{index + 1}</Text>
                  <Text style={styles.periodTime}>{startTime}</Text>
                  <Text style={styles.periodTime}>{endTime}</Text>
                </View>
              </View>
            ))}

            {weekDays.map((day, dayIndex) => {
              const dayCourses = weeklyCourses.filter(
                (course) => course.weekday === day.weekday,
              );
              const laidOutCourses = layoutCoursesWithoutOverlap(dayCourses);
              const laneCount = laidOutCourses[0]?.laneCount ?? 1;
              const laneAreaWidth = dayColumnWidth - 4;
              const laneWidth = laneAreaWidth / laneCount;
              return (
                <View
                  key={day.weekday}
                  style={[
                    styles.dayColumn,
                    {
                      left: TIME_COLUMN_WIDTH + dayIndex * dayColumnWidth,
                      width: dayColumnWidth,
                    },
                    day.isToday && styles.dayColumnToday,
                  ]}
                >
                  {laidOutCourses.map(({ course, laneIndex }) => {
                    const [startPeriod, endPeriod] = getPeriodBounds(course);
                    const hasConflict = conflictCourseIds.has(course.id);
                    return (
                      <Pressable
                        key={course.id}
                        accessibilityRole="button"
                        accessibilityLabel={`${course.title}，${course.startTime}到${course.endTime}，${course.location}`}
                        onPress={() => showCourseDetail(course)}
                        style={({ pressed }) => [
                          styles.courseCell,
                          {
                            backgroundColor: `${course.accent}24`,
                            borderColor: `${course.accent}70`,
                            height:
                              (endPeriod - startPeriod + 1) * PERIOD_ROW_HEIGHT - 5,
                            left: 2 + laneIndex * laneWidth,
                            paddingHorizontal: laneCount > 1 ? 2 : 3,
                            top: (startPeriod - 1) * PERIOD_ROW_HEIGHT + 2,
                            width: Math.max(4, laneWidth - 2),
                            zIndex: 3,
                          },
                          pressed && styles.courseCellPressed,
                        ]}
                      >
                        {hasConflict ? (
                          <View
                            style={[
                              styles.courseConflictDot,
                              { backgroundColor: course.accent },
                            ]}
                          />
                        ) : null}
                        <Text
                          numberOfLines={laneCount > 1 ? 5 : 4}
                          style={[
                            styles.courseName,
                            laneCount > 1 && styles.courseNameCompact,
                            { color: course.accent },
                          ]}
                        >
                          {course.title}
                        </Text>
                        {laneCount === 1 ? (
                          <>
                            <Text numberOfLines={2} style={styles.courseLocation}>
                              {course.location}
                            </Text>
                            <Text numberOfLines={1} style={styles.courseTeacher}>
                              {course.teacher}
                            </Text>
                          </>
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
              );
            })}
          </View>
        </Animated.View>

        <View style={styles.swipeHint}>
          <Ionicons color={colors.inkSoft} name="swap-horizontal" size={15} />
          <Text style={styles.swipeHintText}>左右滑动课表切换周次</Text>
        </View>

        {conflictGroups.length > 0 ? (
          <Surface style={styles.conflictSurface}>
            <View style={styles.conflictHeader}>
              <View style={styles.conflictHeaderIcon}>
                <Ionicons color={colors.coral} name="warning-outline" size={19} />
              </View>
              <View style={styles.conflictHeaderCopy}>
                <Text style={styles.conflictTitle}>
                  第 {selectedWeek} 周课程冲突
                </Text>
                <Text style={styles.conflictDescription}>
                  发现 {conflictGroups.length} 组时间重叠，课表中已分栏显示。
                </Text>
              </View>
            </View>
            {conflictGroups.map((group, groupIndex) => {
              const [startPeriod, endPeriod] = getConflictPeriodRange(group);
              return (
                <View
                  key={`${group[0]?.weekday ?? 0}-${groupIndex}`}
                  style={[
                    styles.conflictGroup,
                    groupIndex < conflictGroups.length - 1 &&
                      styles.conflictGroupBorder,
                  ]}
                >
                  <View style={styles.conflictGroupMeta}>
                    <Text style={styles.conflictWeekday}>
                      {weekdayLabels[group[0]?.weekday ?? 0] ?? '未知'}
                    </Text>
                    <Text style={styles.conflictPeriod}>
                      {startPeriod === endPeriod
                        ? `第 ${startPeriod} 节`
                        : `第 ${startPeriod}-${endPeriod} 节`}
                    </Text>
                    <Text style={styles.conflictCount}>
                      {group.length} 门课程
                    </Text>
                  </View>
                  {group.map((course) => (
                    <Pressable
                      key={course.id}
                      accessibilityRole="button"
                      accessibilityLabel={`查看冲突课程${course.title}`}
                      onPress={() => showCourseDetail(course)}
                      style={({ pressed }) => [
                        styles.conflictCourseRow,
                        pressed && styles.pressed,
                      ]}
                    >
                      <View
                        style={[
                          styles.conflictCourseAccent,
                          { backgroundColor: course.accent },
                        ]}
                      />
                      <View style={styles.conflictCourseCopy}>
                        <Text style={styles.conflictCourseTitle}>
                          {course.title}
                        </Text>
                        <Text style={styles.conflictCourseMeta}>
                          {course.startTime}-{course.endTime} · {course.location}
                        </Text>
                        <Text style={styles.conflictCourseTeacher}>
                          {course.teacher}
                        </Text>
                      </View>
                      <Ionicons
                        color={colors.inkSoft}
                        name="chevron-forward"
                        size={15}
                      />
                    </Pressable>
                  ))}
                </View>
              );
            })}
          </Surface>
        ) : null}

        <View style={styles.syncInfo}>
          <Ionicons color={colors.primary} name="shield-checkmark-outline" size={18} />
          <Text style={styles.syncInfoText}>
            {timetableSource === 'yethan'
              ? `课表由本机教务会话同步${timetableSyncedAt ? ` · ${new Date(timetableSyncedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}` : ''}`
              : '当前为演示课表，点击右上角“同步”登录教务。'}
          </Text>
        </View>

        <SectionHeader title="今日日程" actionLabel="添加待办" onPress={openAgendaEditor} />
        <Surface style={styles.agendaSurface}>
          {todayAgenda.map((item, index) => (
            <View
              key={item.id}
              style={[
                styles.agendaRow,
                index < todayAgenda.length - 1 && styles.agendaRowBorder,
              ]}
            >
              <Text style={styles.agendaTime}>{item.time}</Text>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityLabel={item.title}
                accessibilityState={{ checked: item.completed }}
                onPress={() => toggleAgendaItem(item)}
                style={[
                  styles.agendaCheck,
                  item.completed && styles.agendaCheckCompleted,
                ]}
              >
                {item.completed ? (
                  <Ionicons color={colors.white} name="checkmark" size={14} />
                ) : null}
              </Pressable>
              <Text
                style={[
                  styles.agendaTitle,
                  item.completed && styles.agendaTitleCompleted,
                ]}
              >
                {item.title}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  item.calendarEventId ? '已同步到手机日历' : '同步到手机日历'
                }
                disabled={Boolean(item.calendarEventId) || calendarSyncingId === item.id}
                onPress={() => void syncCalendarItem(item)}
                style={({ pressed }) => [
                  styles.agendaAction,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons
                  color={item.calendarEventId ? colors.success : colors.primary}
                  name={
                    calendarSyncingId === item.id
                      ? 'time-outline'
                      : item.calendarEventId
                        ? 'calendar'
                        : 'calendar-outline'
                  }
                  size={18}
                />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`删除${item.title}`}
                onPress={() => deleteAgendaItem(item)}
                style={({ pressed }) => [
                  styles.agendaAction,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons color={colors.inkSoft} name="trash-outline" size={17} />
              </Pressable>
            </View>
          ))}
          {todayAgenda.length === 0 ? (
            <View style={styles.agendaEmpty}>
              <Ionicons color={colors.primary} name="checkbox-outline" size={24} />
              <View style={styles.agendaEmptyCopy}>
                <Text style={styles.agendaEmptyTitle}>今天还没有待办</Text>
                <Text style={styles.agendaEmptyText}>
                  添加事项和时间，可同步到手机日历并提前提醒。
                </Text>
              </View>
            </View>
          ) : null}
        </Surface>
        <Text style={styles.agendaHint}>日历同步将在事项开始前 5 分钟提醒</Text>
      </PageScroll>

      <YethanLoginModal visible={loginVisible} onClose={() => setLoginVisible(false)} />

      <BottomSheet
        visible={agendaEditorVisible}
        title="添加今日待办"
        description={getTodayLabel()}
        onClose={() => setAgendaEditorVisible(false)}
        footer={
          <View style={styles.editorActions}>
            <AppButton
              label="取消"
              onPress={() => setAgendaEditorVisible(false)}
              style={styles.editorActionButton}
              variant="secondary"
            />
            <AppButton
              disabled={!agendaTitle.trim()}
              label="添加"
              onPress={() => void addAgendaItem()}
              style={styles.editorActionButton}
            />
          </View>
        }
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          style={styles.editorScroll}
        >
          <Text style={styles.formLabel}>待办内容</Text>
          <TextInput
            accessibilityLabel="待办内容"
            autoFocus
            maxLength={60}
            multiline
            onChangeText={setAgendaTitle}
            placeholder="例如：提交实验报告"
            placeholderTextColor={colors.inkSoft}
            selectionColor={colors.primary}
            style={[styles.textInput, styles.agendaTitleInput]}
            value={agendaTitle}
          />

          <Text style={[styles.formLabel, styles.timeFormLabel]}>时间</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`选择时间，当前 ${formatTime(agendaTime)}`}
            onPress={() => setTimePickerVisible((current) => !current)}
            style={({ pressed }) => [
              styles.timeField,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons color={colors.primary} name="time-outline" size={19} />
            <Text style={styles.timeFieldText}>{formatTime(agendaTime)}</Text>
            <Ionicons color={colors.inkSoft} name="chevron-down" size={17} />
          </Pressable>

          {timePickerVisible ? (
            <View style={styles.timePickerWrap}>
              <DateTimePicker
                display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                is24Hour
                mode="time"
                onChange={onTimePickerChange}
                value={agendaTime}
              />
            </View>
          ) : null}

          <View style={styles.calendarSwitchRow}>
            <View style={styles.calendarSwitchCopy}>
              <Text style={styles.calendarSwitchTitle}>同步到手机日历</Text>
              <Text style={styles.calendarSwitchText}>
                创建 30 分钟日程，并在开始前 5 分钟提醒
              </Text>
            </View>
            <Switch
              onValueChange={setSyncToCalendar}
              thumbColor={colors.white}
              trackColor={{ false: colors.line, true: colors.primary }}
              value={syncToCalendar}
            />
          </View>
        </ScrollView>
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  importButton: {
    alignItems: 'center',
    backgroundColor: colors.primarySoft,
    borderRadius: radius.pill,
    flexDirection: 'row',
    gap: 3,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  importLabel: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  weekToolbar: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  weekArrow: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radius.pill,
    borderWidth: 1,
    height: 38,
    justifyContent: 'center',
    width: 38,
  },
  weekArrowDisabled: {
    opacity: 0.3,
  },
  weekToolbarCopy: {
    flex: 1,
  },
  weekTitleRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
  },
  weekTitle: {
    color: colors.ink,
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  weekRange: {
    color: colors.inkMuted,
    fontSize: 11,
    marginTop: 3,
  },
  timetableSurface: {
    alignSelf: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  dayHeaderRow: {
    backgroundColor: colors.surfaceMuted,
    flexDirection: 'row',
    height: 58,
  },
  monthHeader: {
    alignItems: 'center',
    borderRightColor: colors.line,
    borderRightWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
    width: TIME_COLUMN_WIDTH,
  },
  monthNumber: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: '800',
  },
  monthLabel: {
    color: colors.inkMuted,
    fontSize: 9,
    marginTop: 1,
  },
  dayHeader: {
    alignItems: 'center',
    borderRightColor: colors.line,
    borderRightWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
  },
  dayHeaderToday: {
    backgroundColor: colors.ink,
    borderRadius: radius.sm,
    marginVertical: 4,
  },
  dayHeaderLabel: {
    color: colors.inkMuted,
    fontSize: 10,
    fontWeight: '700',
  },
  dayHeaderDate: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: '800',
    marginTop: 2,
  },
  dayHeaderTextToday: {
    color: colors.white,
  },
  tableBody: {
    backgroundColor: '#F7F9FB',
    position: 'relative',
  },
  periodRow: {
    borderBottomColor: colors.line,
    borderBottomWidth: StyleSheet.hairlineWidth,
    left: 0,
    position: 'absolute',
    right: 0,
  },
  timeCell: {
    alignItems: 'center',
    borderRightColor: colors.line,
    borderRightWidth: StyleSheet.hairlineWidth,
    height: '100%',
    justifyContent: 'center',
    width: TIME_COLUMN_WIDTH,
  },
  periodNumber: {
    color: colors.ink,
    fontSize: 11,
    fontWeight: '800',
  },
  periodTime: {
    color: colors.inkSoft,
    fontSize: 7,
    marginTop: 2,
  },
  dayColumn: {
    borderRightColor: colors.line,
    borderRightWidth: StyleSheet.hairlineWidth,
    bottom: 0,
    position: 'absolute',
    top: 0,
  },
  dayColumnToday: {
    backgroundColor: 'rgba(8,127,123,0.025)',
  },
  courseCell: {
    borderRadius: 7,
    borderWidth: 1,
    overflow: 'hidden',
    paddingVertical: 5,
    position: 'absolute',
  },
  courseCellPressed: {
    opacity: 0.72,
  },
  courseConflictDot: {
    borderColor: colors.white,
    borderRadius: radius.pill,
    borderWidth: 1,
    height: 6,
    position: 'absolute',
    right: 2,
    top: 2,
    width: 6,
  },
  courseName: {
    fontSize: 9,
    fontWeight: '800',
    lineHeight: 12,
  },
  courseNameCompact: {
    fontSize: 7,
    lineHeight: 9,
  },
  courseLocation: {
    color: colors.inkMuted,
    fontSize: 7,
    lineHeight: 10,
    marginTop: 3,
  },
  courseTeacher: {
    color: colors.inkSoft,
    fontSize: 7,
    marginTop: 2,
  },
  swipeHint: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 5,
    justifyContent: 'center',
    marginTop: spacing.md,
  },
  swipeHintText: {
    color: colors.inkSoft,
    fontSize: 10,
  },
  conflictSurface: {
    borderColor: `${colors.coral}42`,
    marginTop: spacing.lg,
    paddingVertical: 0,
  },
  conflictHeader: {
    alignItems: 'center',
    backgroundColor: colors.coralSoft,
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.lg,
  },
  conflictHeaderIcon: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    height: 36,
    justifyContent: 'center',
    width: 36,
  },
  conflictHeaderCopy: {
    flex: 1,
  },
  conflictTitle: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: '800',
  },
  conflictDescription: {
    color: colors.inkMuted,
    fontSize: 10,
    lineHeight: 16,
    marginTop: 2,
  },
  conflictGroup: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  conflictGroupBorder: {
    borderBottomColor: colors.line,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  conflictGroupMeta: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  conflictWeekday: {
    color: colors.coral,
    fontSize: 11,
    fontWeight: '800',
  },
  conflictPeriod: {
    color: colors.ink,
    fontSize: 11,
    fontWeight: '700',
  },
  conflictCount: {
    color: colors.inkSoft,
    fontSize: 9,
    marginLeft: 'auto',
  },
  conflictCourseRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  conflictCourseAccent: {
    borderRadius: radius.pill,
    height: 28,
    width: 3,
  },
  conflictCourseCopy: {
    flex: 1,
  },
  conflictCourseTitle: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 17,
  },
  conflictCourseMeta: {
    color: colors.inkMuted,
    fontSize: 9,
    lineHeight: 14,
    marginTop: 2,
  },
  conflictCourseTeacher: {
    color: colors.inkSoft,
    fontSize: 9,
    lineHeight: 14,
  },
  syncInfo: {
    alignItems: 'flex-start',
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.lg,
    padding: spacing.md,
  },
  syncInfoText: {
    color: colors.primaryDark,
    flex: 1,
    fontSize: 10,
    lineHeight: 16,
  },
  agendaSurface: {
    paddingVertical: 0,
  },
  agendaRow: {
    alignItems: 'center',
    flexDirection: 'row',
    minHeight: 64,
    paddingVertical: spacing.sm,
  },
  agendaRowBorder: {
    borderBottomColor: colors.line,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  agendaTime: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '800',
    width: 44,
  },
  agendaCheck: {
    alignItems: 'center',
    borderColor: colors.line,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    height: 22,
    justifyContent: 'center',
    marginRight: spacing.sm,
    width: 22,
  },
  agendaCheckCompleted: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  agendaTitle: {
    color: colors.ink,
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 19,
  },
  agendaTitleCompleted: {
    color: colors.inkSoft,
    textDecorationLine: 'line-through',
  },
  agendaAction: {
    alignItems: 'center',
    height: 34,
    justifyContent: 'center',
    width: 34,
  },
  agendaEmpty: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.md,
    paddingVertical: spacing.xl,
  },
  agendaEmptyCopy: {
    flex: 1,
  },
  agendaEmptyTitle: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: '700',
  },
  agendaEmptyText: {
    color: colors.inkMuted,
    fontSize: 10,
    lineHeight: 16,
    marginTop: 3,
  },
  agendaHint: {
    color: colors.inkSoft,
    fontSize: 9,
    marginTop: spacing.sm,
    textAlign: 'right',
  },
  editorActions: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  editorActionButton: {
    flex: 1,
  },
  editorScroll: {
    maxHeight: 430,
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
    paddingHorizontal: spacing.lg,
  },
  agendaTitleInput: {
    minHeight: 82,
    paddingTop: spacing.md,
    textAlignVertical: 'top',
  },
  timeFormLabel: {
    marginTop: spacing.xl,
  },
  timeField: {
    alignItems: 'center',
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.line,
    borderRadius: radius.md,
    borderWidth: 1,
    flexDirection: 'row',
    gap: spacing.sm,
    height: 50,
    paddingHorizontal: spacing.lg,
  },
  timeFieldText: {
    color: colors.ink,
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
  },
  timePickerWrap: {
    marginTop: spacing.sm,
  },
  calendarSwitchRow: {
    alignItems: 'center',
    borderTopColor: colors.line,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.xl,
    paddingTop: spacing.lg,
  },
  calendarSwitchCopy: {
    flex: 1,
  },
  calendarSwitchTitle: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: '700',
  },
  calendarSwitchText: {
    color: colors.inkMuted,
    fontSize: 10,
    lineHeight: 16,
    marginTop: 3,
  },
  pressed: {
    opacity: 0.65,
  },
});
