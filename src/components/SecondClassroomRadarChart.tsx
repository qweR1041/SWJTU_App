import { View } from 'react-native';
import Svg, {
  Circle,
  G,
  Line,
  Polygon,
  Text as SvgText,
  TSpan,
} from 'react-native-svg';
import { colors } from '../theme';
import { SecondClassroomCategory } from '../services/secondClassroom';

type Props = {
  categories: SecondClassroomCategory[];
  size: number;
};

const LABELS: Array<[string, string]> = [
  ['思想政治', '与道德素养'],
  ['心理素质', '与身体素质'],
  ['艺术体验', '与审美修养'],
  ['文化沟通', '与交往能力'],
  ['社会工作', '与领导能力'],
  ['学术科技', '与创新创业'],
  ['社会实践', '与志愿服务'],
];

function point(index: number, count: number, center: number, radius: number) {
  const angle = -Math.PI / 2 + (Math.PI * 2 * index) / count;
  return {
    x: center + Math.cos(angle) * radius,
    y: center + Math.sin(angle) * radius,
  };
}

function pointsFor(
  categories: SecondClassroomCategory[],
  center: number,
  radius: number,
  type: 'required' | 'earned',
) {
  return categories
    .map((category, index) => {
      const value =
        type === 'required'
          ? category.requiredHours
          : category.earnedHours;
      const max = Math.max(
        1,
        category.requiredHours,
        category.earnedHours,
      );
      const item = point(index, categories.length, center, radius * (value / max));
      return `${item.x},${item.y}`;
    })
    .join(' ');
}

export function SecondClassroomRadarChart({ categories, size }: Props) {
  const center = size / 2;
  const radius = Math.max(72, size * 0.31);

  return (
    <View style={{ alignSelf: 'center', height: size, width: size }}>
      <Svg height={size} viewBox={`0 0 ${size} ${size}`} width={size}>
        {[0.25, 0.5, 0.75, 1].map((ratio) => {
          const polygon = categories
            .map((_, index) => {
              const item = point(
                index,
                categories.length,
                center,
                radius * ratio,
              );
              return `${item.x},${item.y}`;
            })
            .join(' ');
          return (
            <Polygon
              key={ratio}
              fill="none"
              points={polygon}
              stroke="rgba(8,127,123,0.16)"
              strokeWidth={1}
            />
          );
        })}

        <G>
          {categories.map((_, index) => {
            const item = point(index, categories.length, center, radius);
            return (
              <Line
                key={index}
                stroke="rgba(8,127,123,0.14)"
                strokeWidth={1}
                x1={center}
                x2={item.x}
                y1={center}
                y2={item.y}
              />
            );
          })}
        </G>

        <Polygon
          fill="rgba(40,121,185,0.22)"
          points={pointsFor(categories, center, radius, 'required')}
          stroke={colors.blue}
          strokeWidth={2}
        />
        <Polygon
          fill="rgba(227,111,92,0.18)"
          points={pointsFor(categories, center, radius, 'earned')}
          stroke={colors.coral}
          strokeWidth={2}
        />
        <Circle cx={center} cy={center} fill={colors.primary} r={3} />

        {categories.map((_, index) => {
          const item = point(index, categories.length, center, radius + 22);
          const label = LABELS[index] ?? ['其他', ''];
          const anchor =
            item.x < center - 8 ? 'end' : item.x > center + 8 ? 'start' : 'middle';
          return (
            <SvgText
              key={index}
              fill={colors.inkMuted}
              fontSize={9}
              fontWeight="600"
              textAnchor={anchor}
              x={item.x}
              y={item.y}
            >
              <TSpan x={item.x} y={item.y}>
                {label[0]}
              </TSpan>
              <TSpan x={item.x} y={item.y + 11}>
                {label[1]}
              </TSpan>
            </SvgText>
          );
        })}
      </Svg>
    </View>
  );
}
