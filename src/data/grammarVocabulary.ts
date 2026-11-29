// Scene cards also contain inflected words and whole utterances. These are the
// additional nominal hosts and dictionary forms usable in grammar exercises.
export const sceneNounGroups = [
  { tags: 'time', words: '아침|매일|이번 주|다음 주|월요일|금요일|주말|오늘|어제|내일|지금|시간' },
  { tags: 'place seen', words: '방|부엌|화장실|공원|주차장|정류장|입구|출구|가게|편의점|은행|궁|박물관|약국|병원|경찰서|마을|농장|네더|엔드|네더 요새' },
  { tags: 'food thing', words: '비빔밥|불고기|라면|쿠키' },
  { tags: 'person seen', words: '엄마|아빠|할머니|할아버지|동생|누나|오빠' },
  { tags: 'seen', words: '오리|적|엔더맨|엔더 드래곤|날씨|불|용암' },
  { tags: 'thing seen ride', words: '택시' },
  { tags: 'thing reading', words: '메뉴' },
  { tags: 'thing seen', words: '코트|침대|창문|소파|문|게임|우산|손|발|머리|배|여권|돈|지갑|약|목재|참나무 원목|참나무 판자|제작대|도구|곡괭이|도끼|조약돌|화로|석탄|검|철|철 광석|철 주괴|더 좋은 도구|철 곡괭이|방패|다이아몬드|다이아몬드 곡괭이|흑요석|부싯돌과 부시|네더 차원문|블레이즈 막대기|엔더 진주|엔더의 눈|엔드 차원문|겉날개' },
  { tags: '', words: '일|이|삼|사|오|육|칠|팔|구|십|하나|둘|셋|넷|원|주소|예약|직진|왼쪽|오른쪽|타이틀 화면|싱글플레이|멀티플레이|게임 종료|설정|언어|조작|비디오 설정|음악 및 소리|난이도|세계 선택|새로운 세계 만들기|게임 모드|서바이벌|크리에이티브' },
]

export const sceneActions = [
  ['씻다', 'wash up', 'washed up', 'washing up'], ['입다', 'wear', 'wore', 'wearing'],
  ['닦다', 'brush', 'brushed', 'brushing'], ['공부하다', 'study', 'studied', 'studying'],
  ['만나다', 'meet', 'met', 'meeting'], ['쉬다', 'rest', 'rested', 'resting'],
  ['좋아하다', 'like', 'liked', 'liking'], ['잃어버리다', 'lose', 'lost', 'losing'],
  ['전화하다', 'call', 'called', 'calling'], ['열다', 'open', 'opened', 'opening'],
  ['닫다', 'close', 'closed', 'closing'], ['주다', 'give', 'gave', 'giving'],
  ['다녀오다', 'go and come back', 'went and came back', 'going and coming back'],
  ['조심하다', 'take care', 'took care', 'taking care'],
] as const

export const sceneQualities = [
  ['맑다', 'clear'], ['따뜻하다', 'warm'], ['시원하다', 'cool'], ['맛없다', 'unappetizing'],
  ['달다', 'sweet'], ['맵다', 'spicy', 'b'], ['멋있다', 'impressive'], ['아프다', 'sick / sore'],
  ['배고프다', 'hungry'], ['목마르다', 'thirsty', 'reu'], ['필요하다', 'necessary'],
  ['괜찮다', 'okay'], ['위험하다', 'dangerous'], ['긴급하다', 'urgent'], ['늦다', 'late'],
  ['미안하다', 'sorry'], ['죄송하다', 'sorry (formal)'], ['고맙다', 'thankful', 'b'], ['반갑다', 'glad to meet someone', 'b'],
] as const
