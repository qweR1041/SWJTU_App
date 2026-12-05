import { Alert, StyleSheet, Text } from 'react-native';
import { useEffect } from 'react';

type Props = {
  visible: boolean;
  onClose: () => void;
};

export function SecondClassroomModal({ visible, onClose }: Props) {
  useEffect(() => {
    if (visible) {
      Alert.alert('请在手机 App 中使用', '第二课堂查询需要学校 WebView 登录会话。');
      onClose();
    }
  }, [onClose, visible]);

  return <Text style={styles.hidden}>第二课堂查询仅在手机 App 中可用</Text>;
}

const styles = StyleSheet.create({
  hidden: {
    display: 'none',
  },
});
