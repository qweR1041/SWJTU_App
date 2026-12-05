export type QuickLink = {
  name: string;
  url: string;
  category: '工学院系' | '理学与生命' | '人文社科' | '医学体育' | '特色学院';
};

// Source: 西南交通大学“教学科研单位”官方页面
// https://www.swjtu.edu.cn/jgsz/jxkydw.htm
export const collegeLinks: QuickLink[] = [
  { name: '土木工程学院', url: 'http://civil.swjtu.edu.cn/', category: '工学院系' },
  { name: '机械工程学院', url: 'http://sme.swjtu.edu.cn/', category: '工学院系' },
  { name: '电气工程学院', url: 'http://dqxy.swjtu.edu.cn/', category: '工学院系' },
  { name: '信息科学与技术学院', url: 'http://sist.swjtu.edu.cn/', category: '工学院系' },
  { name: '计算机与人工智能学院', url: 'https://scai.swjtu.edu.cn/', category: '工学院系' },
  { name: '集成电路科学与工程学院', url: 'https://sic.swjtu.edu.cn/', category: '工学院系' },
  { name: '交通运输与物流学院', url: 'http://ctt.swjtu.edu.cn/', category: '工学院系' },
  { name: '材料科学与工程学院', url: 'http://clxy.swjtu.edu.cn/', category: '工学院系' },
  { name: '地球科学与工程学院', url: 'http://gsee.swjtu.edu.cn/', category: '工学院系' },
  { name: '环境科学与工程学院', url: 'https://ese.swjtu.edu.cn/', category: '工学院系' },
  { name: '建筑学院', url: 'http://jzxy.swjtu.edu.cn/', category: '工学院系' },
  { name: '力学与航空航天学院', url: 'http://lixue.swjtu.edu.cn/', category: '工学院系' },
  { name: '智慧城市与交通学院', url: 'https://iscit.swjtu.edu.cn/', category: '工学院系' },
  { name: '设计艺术学院', url: 'https://design.swjtu.edu.cn/', category: '人文社科' },
  { name: '经济管理学院', url: 'http://glxy.swjtu.edu.cn/', category: '人文社科' },
  { name: '外国语学院', url: 'http://sfl.swjtu.edu.cn/', category: '人文社科' },
  { name: '人文学院', url: 'http://rwxy.swjtu.edu.cn/', category: '人文社科' },
  { name: '公共管理学院', url: 'http://gg.swjtu.edu.cn/', category: '人文社科' },
  { name: '马克思主义学院', url: 'http://zzxy.swjtu.edu.cn/', category: '人文社科' },
  { name: '数学学院', url: 'http://maths.swjtu.edu.cn/', category: '理学与生命' },
  { name: '物理科学与技术学院', url: 'http://phys.swjtu.edu.cn/', category: '理学与生命' },
  { name: '化学学院', url: 'http://chem.swjtu.edu.cn/', category: '理学与生命' },
  { name: '生命科学与工程学院', url: 'http://bioeng.swjtu.edu.cn/', category: '理学与生命' },
  { name: '医学院', url: 'http://cm.swjtu.edu.cn/', category: '医学体育' },
  { name: '体育学院', url: 'http://sports.swjtu.edu.cn/', category: '医学体育' },
  { name: '西南交大-利兹学院', url: 'http://leeds.swjtu.edu.cn/', category: '特色学院' },
  { name: '茅以升学院', url: 'http://mys.swjtu.edu.cn/', category: '特色学院' },
  { name: '天佑铁道学院', url: 'https://tyri.swjtu.edu.cn/', category: '特色学院' },
  { name: '国家卓越工程师学院', url: 'https://ees.swjtu.edu.cn/index.htm', category: '特色学院' },
  { name: '学生创新实践中心（创新创业学院）', url: 'https://sieetc.swjtu.edu.cn/', category: '特色学院' },
  { name: '国际教育学院', url: 'https://sie.swjtu.edu.cn/', category: '特色学院' },
  { name: '继续教育学院', url: 'https://sce.swjtu.edu.cn/', category: '特色学院' },
];

export const courseReviewLinks = [
  {
    name: 'ECHO',
    caption: '课程评价与学习经验',
    url: 'https://cancir.xyz/',
    icon: 'chatbubbles-outline' as const,
  },
  {
    name: '活水',
    caption: '课程评价与经验分享',
    url: 'https://huoshui.org/',
    icon: 'water-outline' as const,
  },
];

export const campusPortalLinks = [
  {
    name: '扬华学堂',
    caption: '教务系统与教学服务',
    url: 'https://yhxt.swjtu.edu.cn/',
    icon: 'school-outline' as const,
  },
  {
    name: '扬华素质网',
    caption: '学生事务与综合素质服务',
    url: 'https://xg.swjtu.edu.cn/web',
    icon: 'ribbon-outline' as const,
  },
];
