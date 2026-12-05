import { Ionicons } from '@expo/vector-icons';
import { Asset } from 'expo-asset';
import * as MediaLibrary from 'expo-media-library';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ElementRef,
} from 'react';
import {
  Alert,
  Animated,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ImageSourcePropType,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, radius, spacing } from '../theme';

export type GalleryImage = {
  source: ImageSourcePropType;
  title: string;
};

type Props = {
  visible: boolean;
  images: GalleryImage[];
  initialIndex?: number;
  onClose: () => void;
};

type ZoomableImageProps = {
  source: ImageSourcePropType;
  width: number;
  height: number;
};

function touchDistance(
  touches: ReadonlyArray<{ pageX: number; pageY: number }>,
) {
  const first = touches[0];
  const second = touches[1];
  if (!first || !second) {
    return 0;
  }
  return Math.hypot(second.pageX - first.pageX, second.pageY - first.pageY);
}

function ZoomableImage({ source, width, height }: ZoomableImageProps) {
  const scale = useRef(new Animated.Value(1)).current;
  const translateX = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(0)).current;
  const scaleRef = useRef(1);
  const offsetRef = useRef({ x: 0, y: 0 });
  const gestureRef = useRef({
    distance: 0,
    scale: 1,
    x: 0,
    y: 0,
  });

  const settleTransform = () => {
    const nextScale = Math.max(1, Math.min(4, scaleRef.current));
    const nextOffset =
      nextScale <= 1.01 ? { x: 0, y: 0 } : offsetRef.current;
    scaleRef.current = nextScale <= 1.01 ? 1 : nextScale;
    offsetRef.current = nextOffset;
    Animated.parallel([
      Animated.spring(scale, {
        toValue: scaleRef.current,
        useNativeDriver: true,
        speed: 24,
        bounciness: 2,
      }),
      Animated.spring(translateX, {
        toValue: nextOffset.x,
        useNativeDriver: true,
        speed: 24,
        bounciness: 2,
      }),
      Animated.spring(translateY, {
        toValue: nextOffset.y,
        useNativeDriver: true,
        speed: 24,
        bounciness: 2,
      }),
    ]).start();
  };

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponderCapture: (event) =>
          event.nativeEvent.touches.length >= 2,
        onMoveShouldSetPanResponder: (event, gesture) =>
          event.nativeEvent.touches.length >= 2 ||
          (scaleRef.current > 1.01 &&
            (Math.abs(gesture.dx) > 4 || Math.abs(gesture.dy) > 4)),
        onMoveShouldSetPanResponderCapture: (event, gesture) =>
          event.nativeEvent.touches.length >= 2 ||
          (scaleRef.current > 1.01 &&
            (Math.abs(gesture.dx) > 4 || Math.abs(gesture.dy) > 4)),
        onPanResponderGrant: (event) => {
          gestureRef.current = {
            distance: touchDistance(event.nativeEvent.touches),
            scale: scaleRef.current,
            x: offsetRef.current.x,
            y: offsetRef.current.y,
          };
        },
        onPanResponderMove: (event, gesture) => {
          const touches = event.nativeEvent.touches;
          if (touches.length >= 2) {
            const distance = touchDistance(touches);
            if (gestureRef.current.distance <= 0) {
              gestureRef.current.distance = distance;
              gestureRef.current.scale = scaleRef.current;
              return;
            }
            const nextScale = Math.max(
              1,
              Math.min(
                4,
                gestureRef.current.scale *
                  (distance / gestureRef.current.distance),
              ),
            );
            scaleRef.current = nextScale;
            scale.setValue(nextScale);
            return;
          }

          if (scaleRef.current > 1.01) {
            const maxX = (width * (scaleRef.current - 1)) / 2;
            const maxY = (height * (scaleRef.current - 1)) / 2;
            offsetRef.current = {
              x: Math.max(
                -maxX,
                Math.min(maxX, gestureRef.current.x + gesture.dx),
              ),
              y: Math.max(
                -maxY,
                Math.min(maxY, gestureRef.current.y + gesture.dy),
              ),
            };
            translateX.setValue(offsetRef.current.x);
            translateY.setValue(offsetRef.current.y);
          }
        },
        onPanResponderRelease: settleTransform,
        onPanResponderTerminate: settleTransform,
        onPanResponderTerminationRequest: () => false,
      }),
    [height, scale, translateX, translateY, width],
  );

  return (
    <View style={[styles.zoomPage, { width, height }]} {...responder.panHandlers}>
      <Animated.Image
        resizeMode="contain"
        source={source}
        style={[
          styles.fullImage,
          {
            transform: [{ translateX }, { translateY }, { scale }],
          },
        ]}
      />
    </View>
  );
}

export function ImageGalleryModal({
  visible,
  images,
  initialIndex = 0,
  onClose,
}: Props) {
  const { width, height } = useWindowDimensions();
  const scrollRef = useRef<ElementRef<typeof ScrollView>>(null);
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [saving, setSaving] = useState(false);
  const [galleryHeight, setGalleryHeight] = useState(0);

  useEffect(() => {
    if (!visible) {
      return;
    }
    const safeIndex = Math.max(0, Math.min(images.length - 1, initialIndex));
    setCurrentIndex(safeIndex);
    const timer = setTimeout(() => {
      scrollRef.current?.scrollTo({ x: safeIndex * width, animated: false });
    }, 40);
    return () => clearTimeout(timer);
  }, [images.length, initialIndex, visible, width]);

  const saveCurrentImage = async () => {
    const image = images[currentIndex];
    if (!image || saving) {
      return;
    }
    if (Platform.OS === 'web') {
      Alert.alert('请在手机中保存', '图片保存功能在 Android 和 iOS App 中可用。');
      return;
    }

    setSaving(true);
    try {
      const asset = Asset.fromModule(image.source as number);
      await asset.downloadAsync();
      const permission = await MediaLibrary.requestPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('需要相册权限', '请允许“交大生活”保存图片到相册。');
        return;
      }
      const localUri = asset.localUri ?? asset.uri;
      await MediaLibrary.saveToLibraryAsync(localUri);
      Alert.alert('保存成功', '图片已保存到手机相册。');
    } catch {
      Alert.alert('保存失败', '无法保存图片，请检查相册权限后重试。');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="关闭图片"
            onPress={onClose}
            style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
          >
            <Ionicons color={colors.white} name="close" size={24} />
          </Pressable>
          <Text numberOfLines={1} style={styles.headerTitle}>
            {images[currentIndex]?.title ?? '后勤保障部服务索引'}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="保存当前图片"
            disabled={saving}
            onPress={() => void saveCurrentImage()}
            style={({ pressed }) => [
              styles.headerButton,
              saving && styles.disabled,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons
              color={colors.white}
              name={saving ? 'hourglass-outline' : 'download-outline'}
              size={22}
            />
          </Pressable>
        </View>

        <ScrollView
          ref={scrollRef}
          horizontal
          pagingEnabled
          bounces={false}
          decelerationRate="fast"
          onMomentumScrollEnd={(event) => {
            const nextIndex = Math.round(
              event.nativeEvent.contentOffset.x / width,
            );
            setCurrentIndex(Math.max(0, Math.min(images.length - 1, nextIndex)));
          }}
          onLayout={(event) => {
            setGalleryHeight(event.nativeEvent.layout.height);
          }}
          showsHorizontalScrollIndicator={false}
          style={styles.gallery}
        >
          {images.map((image) => (
            <ZoomableImage
              key={image.title}
              height={galleryHeight || Math.max(240, height - 120)}
              source={image.source}
              width={width}
            />
          ))}
        </ScrollView>

        <View style={styles.footer}>
          <Text style={styles.pageText}>
            {currentIndex + 1} / {images.length}
          </Text>
          <View style={styles.dots}>
            {images.map((image, index) => (
              <View
                key={image.title}
                style={[
                  styles.dot,
                  index === currentIndex && styles.dotActive,
                ]}
              />
            ))}
          </View>
          <Text style={styles.gestureHint}>左右滑动切换 · 双指缩放</Text>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: '#05080A',
    flex: 1,
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.md,
    minHeight: 58,
    paddingHorizontal: spacing.lg,
  },
  headerButton: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: radius.pill,
    height: 40,
    justifyContent: 'center',
    width: 40,
  },
  headerTitle: {
    color: colors.white,
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  disabled: {
    opacity: 0.5,
  },
  gallery: {
    flex: 1,
  },
  zoomPage: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  fullImage: {
    height: '100%',
    width: '100%',
  },
  footer: {
    alignItems: 'center',
    minHeight: 58,
    paddingBottom: spacing.sm,
  },
  pageText: {
    color: colors.white,
    fontSize: 12,
    fontWeight: '700',
  },
  dots: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 7,
  },
  dot: {
    backgroundColor: 'rgba(255,255,255,0.32)',
    borderRadius: radius.pill,
    height: 5,
    width: 5,
  },
  dotActive: {
    backgroundColor: colors.white,
    width: 17,
  },
  gestureHint: {
    color: 'rgba(255,255,255,0.58)',
    fontSize: 9,
    marginTop: 7,
  },
  pressed: {
    opacity: 0.65,
  },
});
