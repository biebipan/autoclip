import type { PlatformKey, Stage } from '../types';

export const SITE = {
  name: '抖片工坊',
  tagline: '一条长视频，点两下，出各平台短片',
  heroTitle: '不用装环境，贴一条长视频，点两下就出片',
  heroSub:
    '把播客、访谈、口播、课程录像批量拆成抖音、小红书、TikTok、Reels、YouTube Shorts 能发的短片，封面、标题、简介、话题和下载包一次给齐。',
  primaryAction: '一键拆片',
  secondaryAction: '生成发布包并下载',
  demoLink: '观看 3 分钟演示',
  guideLink: '使用说明',
  historyLink: '历史记录',
  publishLink: '一键发布',
  exampleLink: '示例效果',
  demoBadge: '示例模式 · 使用示例数据',
};

export const PLATFORMS: Array<{
  key: PlatformKey;
  label: string;
  ratio: '9:16' | '16:9';
  style: string;
  advanced?: boolean;
}> = [
  { key: 'douyin', label: '抖音', ratio: '9:16', style: '访谈式' },
  { key: 'xiaohongshu', label: '小红书', ratio: '9:16', style: '访谈式' },
  { key: 'tiktok', label: 'TikTok', ratio: '9:16', style: '满屏播客' },
  { key: 'reels', label: 'Reels', ratio: '9:16', style: '满屏播客' },
  { key: 'shorts', label: 'YouTube Shorts', ratio: '9:16', style: '满屏播客' },
  { key: 'bilibili', label: 'B 站', ratio: '16:9', style: '横版', advanced: true },
  { key: 'youtube', label: 'YouTube 横版', ratio: '16:9', style: '横版', advanced: true },
];

export const DEFAULT_PLATFORMS: PlatformKey[] = [
  'douyin',
  'xiaohongshu',
  'tiktok',
  'reels',
  'shorts',
];

export const STAGES: Array<{ key: Stage; label: string; message: string }> = [
  { key: 'received', label: '接收素材', message: '正在接收并校验你的视频…' },
  { key: 'transcribe', label: '转写 / 读取字幕', message: '正在识别语音或读取已有字幕…' },
  { key: 'select', label: '片段筛选', message: '正在挑选适合短视频的高光片段…' },
  { key: 'frame', label: '画面取景', message: '正在按平台画幅重新取景…' },
  { key: 'package', label: '字幕与包装', message: '正在加字幕、封面和发布文案…' },
  { key: 'done', label: '生成结果', message: '短片已生成，正在准备结果页…' },
];

export const ERRORS = {
  emptyUrl: '请先粘贴一条视频链接，或切换到「上传本地视频」。',
  invalidUrl: '链接看起来不正确，请填写以 http:// 或 https:// 开头的公开视频地址。',
  emptyFile: '请先选择一个本地视频文件。',
  invalidFileType: '只支持常见视频文件（mp4 / mov / webm / mkv）。',
  fileTooLarge: '文件超过 500 MB，请压缩后重试，或改用视频链接。',
  noPlatform: '请至少选择一个平台。',
  healthDown: '当前未连接出片服务，已切换到示例模式，界面可用但不会真实处理视频。',
  taskFailed: '出片失败，请检查素材后重试。',
  downloadFailed: '发布包下载失败，请重试；当前结果仍在页面上。',
  network: '网络连接失败，请检查网络后重试。',
  retry: '重新生成',
  tryAgain: '重试',
};

export const RESULTS = {
  checkBeforeDownload: '下载前请检查字幕、取景与内容完整性，确认无误后再下载发布包。',
  play: '播放短片',
  openClip: '查看这条短片',
  copy: '复制发布文案',
  copied: '已复制',
  expand: '展开备选片段',
  collapse: '收起备选片段',
  duration: '时长',
  ratio: '画幅',
  rank: '推荐序号',
  taskId: '任务编号',
  copyTaskId: '复制任务编号',
  downloading: '正在生成发布包…',
  downloadHint: '发布包为 ZIP，内含视频、封面和标题/简介/话题文案。',
  descriptionMissing: '简介未提供，发布前请补充。',
  hashtagsMissing: '话题未提供，发布前请补充。',
  downloadVideo: '单独下载视频',
  downloadThumbnail: '下载封面',
};

export const DEMO = {
  note: '本演示为加速展示，使用示例素材与预生成结果，不代表真实处理耗时，也不需要任何密钥。',
  subtitle: '演示字幕（SRT）',
  downloadVideo: '下载演示视频',
  unavailable: '演示视频加载失败，你可以直接下载观看。',
};

// 中文使用说明：id 与 design.md 第 8 节固定锚点一致
export type GuideSection = { id: string; title: string; paragraphs: string[]; list?: string[] };
export const GUIDE_SECTIONS: GuideSection[] = [
  {
    id: 'what',
    title: '这个工具能做什么',
    paragraphs: [
      '抖片工坊把一条长视频批量拆成适合各短视频平台发布的短片。你不需要安装 Python、FFmpeg、命令行工具或任何模型，只要打开浏览器，粘贴视频链接或上传本地视频，点击「一键拆片」，再点击「生成发布包并下载」即可。',
      '每条短片都带有平台画幅、封面、标题、简介、话题和可直接播放的视频预览。系统不会替你登录任何平台，也不会自动发布内容。',
    ],
  },
  {
    id: 'quick',
    title: '30 秒快速开始',
    paragraphs: ['按下面三步操作，就能拿到第一份多平台短片发布包。'],
    list: [
      '在首页粘贴一条公开可访问的视频链接，或上传一个本地视频文件。',
      '保持默认勾选的平台不变，点击「一键拆片」，等待阶段进度走完。',
      '在结果页检查短片，点击「生成发布包并下载」，解压后即可按平台发布。',
    ],
  },
  {
    id: 'input',
    title: '如何填写视频链接或上传文件',
    paragraphs: [
      '在「贴视频链接」标签下，填写以 http:// 或 https:// 开头的公开视频地址，例如公开可访问的课程录像或访谈页面。链接必须能被服务直接访问；受登录、防盗链或地域限制的视频可能无法读取，这时请改用上传方式。',
      '在「上传本地视频」标签下，选择 mp4、mov、webm 或 mkv 文件，单个文件建议不超过 500 MB。上传期间按钮会显示「正在创建任务…」；请保持页面打开，创建成功后会自动进入进度页。',
      '填写错误时，输入框下方会给出中文原因，已填写的内容不会被清空，改好后重新点击即可。',
    ],
  },
  {
    id: 'platforms',
    title: '支持哪些平台和画幅',
    paragraphs: [
      '默认推荐并勾选五个平台：抖音、小红书、TikTok、Reels 和 YouTube Shorts，均为 9:16 竖屏画幅，适合手机端沉浸观看。',
      '展开「高级设置」还可以选择 B 站和 YouTube 横版（16:9），以及竖版风格等选项。每个成功平台至少产出一条可播放短片；能力允许时会按评分展示最多十条候选，默认只展示前三条，其余可在结果页展开查看。',
    ],
  },
  {
    id: 'subtitles',
    title: '字幕与转写说明',
    paragraphs: [
      '如果视频自带可读字幕，系统会优先使用；否则会按服务端的转写配置识别语音并生成字幕。转写语言、是否使用云端服务等选项由服务运维配置，普通用户无需设置。',
      '云端转写或模型服务可能产生按量费用，费用由服务提供方承担或按后台配置结算，界面不会要求你填写任何密钥。生成结果后请务必人工检查字幕是否准确。',
    ],
  },
  {
    id: 'results',
    title: '如何查看结果和播放短片',
    paragraphs: [
      '任务完成后会自动进入结果页。每张卡片对应一条短片，展示平台、画幅、时长、封面、标题、简介和话题；点击卡片上的播放按钮即可在当前页面预览。',
      '如果想先看更多候选，点击「展开备选片段」。每张卡片都提供独立下载入口，方便只取某一条；主路径的「生成发布包并下载」会把全部结果打包。',
      '播放或发布前，请确认画面取景、字幕和内容完整性符合你的要求。',
    ],
  },
  {
    id: 'download',
    title: '如何下载和解压发布包',
    paragraphs: [
      '在结果页点击「生成发布包并下载」即可获得一个 ZIP 文件。文件内按平台分目录，包含视频（mp4）、封面（jpg）和文案（txt，含标题、简介与话题），文件名包含平台标识与序号，便于对应发布。',
      '下载失败时页面会给出中文提示，结果不会丢失，点击「重试」即可重新下载。使用系统自带的解压工具或常见解压软件打开 ZIP 即可。',
    ],
  },
  {
    id: 'faq',
    title: '常见问题与故障排查',
    paragraphs: [
      '如果首页显示「示例模式 · 使用示例数据」，说明当前没有连接出片服务；你仍可浏览界面、查看说明和演示，但不会真实处理视频。请联系服务管理员或按 README 启动后端服务。',
      '如果提示链接无法访问，请确认链接是公开可访问且无需登录的；必要时改用上传本地视频。如果长时间停在某个阶段，可查看任务编号并联系管理员，页面会持续显示当前阶段而不是空白。',
      '如果任务失败，页面会保留任务编号并提供「重新生成」按钮；单个任务失败不会影响你创建新任务。',
    ],
  },
  {
    id: 'privacy',
    title: '隐私、费用与素材版权提醒',
    paragraphs: [
      '你上传或填写的视频会被提交到服务端进行处理，处理过程中可能调用云端转写或模型服务，因此可能产生第三方按量费用；具体费用与数据处理方式以服务提供方说明为准。',
      '本工具不会在你未主动确认的情况下，把视频或结果发布到任何第三方平台。请仅上传你拥有版权或已获得授权的视频素材，并在发布前自行确认内容合规。演示使用示例素材，不代表任何真实账号数据。',
    ],
  },
  {
    id: 'demo',
    title: '3 分钟演示入口',
    paragraphs: [
      '首次使用建议先看演示：点击页面顶部的「观看 3 分钟演示」，或打开演示页，即可在当前站点内播放带中文字幕的操作视频，完整展示输入素材、选择平台、一键拆片、查看结果和下载发布包五个环节。',
      '演示为加速展示并使用示例素材，真实处理时间取决于素材长度与服务配置。演示页也提供视频与字幕的直接下载链接。',
    ],
  },
];

/** 一键发布页：各平台官方创作中心的公开入口。地址可能变化，页面会提示以平台官网为准。 */
export const PUBLISH = {
  title: '一键发布到各平台',
  intro:
    '把成片整理成每个平台可直接上传的格式：复制标题/简介/话题、下载视频与封面、直达官方创作中心。',
  boundaryTitle: '关于"一键发布"的说明',
  boundary:
    '抖音、小红书、B 站等平台没有面向普通用户的公开发布接口，本站无法替你登录或提交内容。发布页帮你完成所有准备工作（文案、素材、直达上传页），最后一步「确认发布」需要你在对应平台的官方页面完成。我们不会保存你的平台账号或凭据，也不会代替你发布任何内容。',
  selectTask: '选择要发布的任务',
  selectHint: '仅显示已完成的拆片任务',
  noTask: '还没有可发布的成片。先去首页拆一条视频，再来这里发布。',
  goNew: '去首页拆片',
  openStudio: '打开官方创作中心',
  studioHint: '官方地址可能调整；若打不开，请从平台官网进入创作中心。',
  copyCopy: '复制发布文案',
  copied: '已复制',
  downloadVideo: '下载视频',
  downloadThumbnail: '下载封面',
  markPublished: '标记已发布',
  marked: '已发布',
  unmark: '取消标记',
  progress: '发布进度',
  publishedCount: (done: number, total: number): string => `已标记 ${done} / ${total} 条`,
  localOnly: '发布标记只保存在当前浏览器，不会上传，也不会反映到平台账号。',
  loadFailed: '该任务的短片加载失败，请稍后重试。',
  noClips: '该任务暂无可发布的短片。',
  packageBtn: '下载整包（含全部平台）',
};

export const STUDIO_URLS: Partial<Record<PlatformKey, string>> = {
  douyin: 'https://creator.douyin.com/creator-micro/content/upload',
  xiaohongshu: 'https://creator.xiaohongshu.com/publish/publish',
  tiktok: 'https://www.tiktok.com/upload',
  reels: 'https://www.facebook.com/creatorstudio/',
  shorts: 'https://studio.youtube.com/',
  youtube: 'https://studio.youtube.com/',
  bilibili: 'https://member.bilibili.com/platform/upload/video/frame',
};
