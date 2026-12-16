/**
 * 행발 종합 설문 (Google Apps Script 웹앱)
 * - 학생: 학번 + 숫자 4자리 비밀번호 → 8개 영역(선택형 + 서술형) 작성. 영역마다 자동 저장, 다시 들어와서 이어 쓰기 가능.
 * - 교사: 첫 화면 아래 '선생님' 버튼 → 교사 비밀번호 → 진행 현황, 학급 키워드 통계,
 *         학생별 종합 보기, 행발 초안 자동 생성, 최종안 저장(글자 수·확인 필요 표현 점검)
 * - 데이터: 이 스프레드시트의 '응답' 시트 (실명 없이 학번만 저장, 비밀번호는 해시로 저장)
 * 설치: 설치가이드.md 참고
 */

/* ================== 선생님이 고칠 수 있는 설정 ================== */

/** 행발 글자 수 기준 (중학교 행동특성 및 종합의견 500자) */
const LIMIT_CHARS = 500;

/**
 * 문항 구성
 * type: multi(여러 개 선택) / single(하나 선택) / text(서술형)
 * min, max: 고를 개수
 * groups: 보기 묶음. 보기 '학생에게 보이는 말|초안에 들어갈 말' ( | 가 없으면 같은 말 )
 * etc: true 이면 '기타(직접 쓰기)' 칸이 나옴
 * 초안에 들어갈 말이 비어 있는 보기(예: '따로 맡은 역할은 없어요|')는 다른 보기와 함께 고를 수 없음
 * opt: true 인 서술형은 비워도 완료로 봄
 * hint: 서술형 도움말, starters: 문장 시작 도우미
 */
const SECTIONS = [
  { id: 'p', title: '나의 성격', icon: '🙂', desc: '7월 설문보다 보기를 늘렸어요. 지금의 나와 가장 가까운 것을 골라 주세요.',
    qs: [
      { id: 'p_kw', type: 'multi', min: 3, max: 6, etc: true, title: '나를 잘 나타내는 성격을 3~6개 골라 주세요.',
        groups: [
          { name: '사람들과 지낼 때', items: ['다정함|다정하고', '배려심이 깊음|배려심이 깊고', '공감을 잘함|공감 능력이 뛰어나고', '친화력이 좋음|친화력이 좋고', '유머 감각이 있음|유머 감각이 있고', '예의 바름|예의 바르고', '너그러움|너그럽고', '솔직함|솔직하고'] },
          { name: '마음과 감정', items: ['침착함|침착하고', '차분함|차분하고', '긍정적임|긍정적이고', '밝고 명랑함|밝고 명랑하며', '감정 조절을 잘함|감정을 잘 조절하고', '낙천적임|낙천적이고', '섬세함|섬세하고', '감수성이 풍부함|감수성이 풍부하고'] },
          { name: '일을 할 때', items: ['책임감이 강함|책임감이 강하고', '성실함|성실하고', '꼼꼼함|꼼꼼하고', '계획적임|계획적이고', '끈기가 있음|끈기가 있고', '신중함|신중하고', '정직함|정직하고', '규칙을 잘 지킴|규칙을 잘 지키고'] },
          { name: '새로운 것 앞에서', items: ['적극적임|적극적이고', '호기심이 많음|호기심이 많고', '도전을 즐김|도전을 즐기고', '승부욕이 있음|승부욕이 있고', '창의적임|창의적이고', '자기주도적임|자기주도적이고', '독립적임|독립적이고', '결단력이 있음|결단력이 있고'] }
        ] },
      { id: 'p_friend', type: 'multi', min: 1, max: 3, title: '친구들은 나를 어떤 친구라고 말할까요? (1~3개)',
        groups: [{ name: '', items: ['믿음직한 친구', '재미있는 친구', '착한 친구', '열정적인 친구', '차분한 친구', '의리 있는 친구', '이야기를 잘 들어주는 친구', '개성 있는 친구', '부지런한 친구', '반응을 잘해 주는 친구', '아는 것이 많은 친구', '정리를 잘하는 친구', '운동을 잘하는 친구', '조용하지만 할 때는 하는 친구', '먼저 다가가는 친구', '고민 상담을 잘해 주는 친구'] }] },
      { id: 'p_change', type: 'single', title: '1학기(7월)와 비교하면 나는?',
        groups: [{ name: '', items: ['거의 비슷해요|', '더 적극적으로 변했어요|1학기에 비해 더 적극적인 모습으로 변화함', '더 차분해졌어요|1학기에 비해 한층 차분해진 모습을 보임', '친구 관계가 넓어졌어요|1학기에 비해 교우 관계의 폭이 넓어짐', '자신감이 생겼어요|1학기에 비해 자신감이 크게 향상됨', '스스로 하는 일이 늘었어요|1학기에 비해 스스로 해내는 일이 늘어남'] }] },
      { id: 'p_story', type: 'text', title: '위 성격이 학교에서 드러난 장면을 하나 써 주세요.',
        hint: '언제 / 어디서 / 무엇을 했는지 + 그때 내 마음. 2~3문장이면 충분해요.',
        starters: ['○○ 시간에 ', '친구가 ', '그때 나는 ', '그래서 ', '이 일로 내가 ~한 사람이라는 것을 알았다.'] }
    ] },

  { id: 'e', title: '학교·학급 행사', icon: '🎉', desc: '올해 참여한 행사와 그때의 나를 떠올려 보세요.',
    qs: [
      { id: 'e_events', type: 'multi', min: 1, max: 20, etc: true, title: '올해 참여한 행사를 모두 골라 주세요.',
        groups: [
          { name: '학급', items: ['학급 규칙 만들기·학급회의', '1인 1역', '학급 단합 활동', '생일 축하 등 학급 이벤트', '자리 바꾸기·모둠 정하기'] },
          { name: '학교', items: ['신입생 적응 활동', '체육대회', '현장체험학습', '학교 축제·발표회', '합창·공연', '진로 체험 활동', '환경 정화·캠페인', '독서 행사', '과학·수학 교내 행사', '학생자치 행사'] }
        ] },
      { id: 'e_role', type: 'multi', min: 1, max: 4, etc: true, title: '행사에서 내가 맡은 역할은? (1~4개)',
        groups: [{ name: '', items: ['선수로 참가|선수', '응원하기|응원', '아이디어 내기|기획', '준비물·소품 준비|준비물 준비', '연습 이끌기|연습 주도', '꾸미기·디자인|꾸미기', '사진·영상 기록|기록', '사회·발표|사회와 발표', '공연·무대 참여|공연', '뒷정리|뒷정리', '친구들 격려하기|격려', '조용히 함께 참여|성실한 참여'] }] },
      { id: 'e_att', type: 'single', title: '행사에 참여한 나의 모습은?',
        groups: [{ name: '', items: ['처음부터 끝까지 적극적이었어요|처음부터 끝까지 적극적으로 참여함', '맡은 일은 확실히 했어요|맡은 일을 책임감 있게 완수함', '분위기를 띄웠어요|활기찬 분위기를 만들어 학급의 단합을 이끎', '조용하지만 성실하게 했어요|묵묵하고 성실하게 참여함', '참여가 조금 아쉬웠어요|'] }] },
      { id: 'e_story', type: 'text', title: '가장 기억에 남는 행사에서 내가 한 일과 느낀 점을 써 주세요.',
        hint: '행사 이름 → 내가 한 일 → 느낀 점·배운 점',
        starters: ['가장 기억에 남는 행사는 ', '나는 ', '힘들었던 점은 ', '끝나고 나서 '] }
    ] },

  { id: 'l', title: '리더십', icon: '🧭', desc: '임원이 아니어도 괜찮아요. 친구들을 이끌거나 도운 작은 순간도 리더십이에요.',
    qs: [
      { id: 'l_roles', type: 'multi', min: 1, max: 6, etc: true, title: '올해 맡았던 역할을 골라 주세요.',
        groups: [{ name: '', items: ['학급 임원|학급 임원', '모둠장|모둠장', '학급 부서장|학급 부서장', '1인 1역 담당|1인 1역 담당', '수행평가 조장|수행평가 조장', '동아리 임원|동아리 임원', '학생회|학생회 활동', '행사 준비 위원|행사 준비 위원', '따로 맡은 역할은 없어요|'] }] },
      { id: 'l_acts', type: 'multi', min: 2, max: 5, title: '친구들과 함께할 때 내가 해 본 행동은? (2~5개)',
        groups: [{ name: '', items: ['친구들 의견을 모아 정했어요|의견 수렴', '먼저 나서서 시작했어요|솔선수범', '역할을 나눴어요|역할 분담', '해야 할 일·시간을 챙겼어요|일정 관리', '혼자 있는 친구를 끼워 줬어요|소외된 친구의 참여 유도', '다툼을 말렸어요|갈등 중재', '규칙을 지키자고 말했어요|규칙 준수 독려', '먼저 모범을 보였어요|모범적인 행동', '모르는 친구에게 설명했어요|친구의 학습 지원', '선생님 말씀을 친구들에게 전했어요|학급 소통 창구 역할', '분위기를 밝게 만들었어요|긍정적인 분위기 조성', '결과에 책임졌어요|결과에 대한 책임감', '뒤에서 조용히 도왔어요|묵묵한 지원'] }] },
      { id: 'l_style', type: 'single', title: '나에게 가까운 리더 모습은?',
        groups: [{ name: '', items: ['앞장서서 이끄는 리더|앞장서서 구성원을 이끄는 리더십', '함께 의논하는 리더|구성원과 함께 의논하는 민주적인 리더십', '뒤에서 받쳐 주는 도우미|리더를 돕고 공동체를 받쳐 주는 팔로워십', '분위기를 살리는 사람|공동체의 분위기를 살리는 친화적인 리더십', '아직 찾는 중이에요|'] }] },
      { id: 'l_story', type: 'text', title: '친구들을 이끌거나 도왔던 경험을 써 주세요.',
        hint: '어떤 상황이었는지 → 내가 한 말이나 행동 → 결과',
        starters: ['모둠 활동에서 ', '친구들이 ', '그래서 내가 ', '결과적으로 '] }
    ] },

  { id: 'c', title: '협력 활동', icon: '🤝', desc: '함께해서 더 잘된 경험을 떠올려 보세요.',
    qs: [
      { id: 'c_situ', type: 'multi', min: 1, max: 8, etc: true, title: '친구들과 협력했던 상황을 모두 골라 주세요.',
        groups: [{ name: '', items: ['모둠 수행평가', '프로젝트·발표 준비', '실험·실습', '체육 팀 경기', '행사 준비', '청소·학급 일', '동아리 활동', '함께 공부하기'] }] },
      { id: 'c_me', type: 'multi', min: 2, max: 5, title: '협력할 때 나는 주로 무엇을 했나요? (2~5개)',
        groups: [{ name: '', items: ['아이디어 내기|아이디어 제안', '자료 찾기|자료 조사', '정리·기록하기|내용 정리와 기록', '발표하기|발표', '만들기·디자인|제작과 디자인', '컴퓨터·기기 다루기|디지털 도구 활용', '의견 맞추기|의견 조율', '친구 의견 끝까지 듣기|경청', '맡은 일 기한 지키기|맡은 일의 기한 준수', '빈 부분 채우기|부족한 부분 보완', '힘내자고 응원하기|구성원 격려', '질문으로 생각 넓히기|질문을 통한 생각 확장'] }] },
      { id: 'c_conf', type: 'single', title: '모둠에서 의견이 부딪히면 나는?',
        groups: [{ name: '', items: ['이야기를 나눠 해결해요|의견이 부딪힐 때 대화로 합의점을 찾음', '내가 먼저 양보해요|의견이 부딪힐 때 먼저 양보하는 너그러움을 보임', '좋은 점을 합쳐 새 방법을 찾아요|서로 다른 의견의 장점을 모아 새로운 해결책을 찾음', '다수결로 정해요|민주적인 절차로 의견을 정함', '잠깐 시간을 두고 생각해요|감정을 가라앉히고 신중하게 판단함', '그냥 넘어가는 편이에요|'] }] },
      { id: 'c_story', type: 'text', title: '협력해서 해낸 경험과 그 경험에서 배운 점을 써 주세요.',
        hint: '무엇을 함께 했는지 → 나의 역할 → 함께해서 좋았던 점·배운 점',
        starters: ['우리 모둠은 ', '내가 맡은 일은 ', '어려웠던 점은 ', '함께해서 '] }
    ] },

  { id: 'k', title: '나눔·배려 실천', icon: '💛', desc: '작은 행동도 모두 소중한 나눔이에요.',
    qs: [
      { id: 'k_acts', type: 'multi', min: 2, max: 6, etc: true, title: '내가 실천한 나눔·배려를 골라 주세요. (2~6개)',
        groups: [
          { name: '친구에게', items: ['모르는 문제 설명해 주기|친구에게 모르는 내용 설명하기', '학용품 빌려주기|학용품 나누기', '혼자 있는 친구에게 먼저 말 걸기|혼자 있는 친구에게 먼저 다가가기', '아픈 친구 보건실 데려다주기|아픈 친구 돌보기', '친구 고민 들어주기|친구의 고민 경청', '칭찬·응원하는 말 하기|칭찬과 응원', '친구 실수 감싸 주기|친구의 실수 감싸 주기', '결석한 친구에게 알림 전해 주기|결석한 친구 챙기기'] },
          { name: '학급·학교에서', items: ['떨어진 쓰레기 줍기|교실 환경 가꾸기', '청소·분리수거 스스로 하기|자발적인 청소와 분리수거', '선생님 일 돕기|학급 일 돕기', '무거운 짐 함께 들기|힘든 일 함께하기', '줄·자리 양보하기|양보', '공용 물건 아껴 쓰기|공용 물품 아끼기'] },
          { name: '학교 밖에서', items: ['봉사활동|봉사활동', '집안일 돕기|가족을 돕는 생활', '이웃·어르신 돕기|이웃을 돕는 생활'] }
        ] },
      { id: 'k_freq', type: 'single', title: '이런 행동을 얼마나 자주 하나요?',
        groups: [{ name: '', items: ['거의 매일|생활 속에서 꾸준히', '일주일에 몇 번|자주', '가끔|때때로', '아직은 적어요|'] }] },
      { id: 'k_story', type: 'text', title: '누군가를 도왔거나, 도움을 받고 고마웠던 일을 써 주세요.',
        hint: '누구를 → 어떻게 도왔는지 → 그 뒤의 변화나 마음',
        starters: ['○○가 힘들어 보여서 ', '나는 ', '고맙다는 말을 듣고 ', '앞으로도 '] }
    ] },

  { id: 'a', title: '어려움을 이겨 낸 경험', icon: '🌱', desc: '이 영역은 선생님만 봐요. 말하고 싶지 않으면 그렇게 골라도 괜찮아요.',
    qs: [
      { id: 'a_type', type: 'multi', min: 1, max: 3, etc: true, title: '올해 힘들었던 일은? (1~3개)',
        groups: [{ name: '', items: ['공부·성적|학업의 어려움', '중학교 생활 적응|새로운 환경 적응', '친구 관계|교우 관계의 어려움', '발표·긴장|발표에 대한 긴장', '운동·체력|체력의 한계', '시간 관리|시간 관리의 어려움', '실패·실수|실패의 경험', '꿈·진로 고민|진로에 대한 고민', '스마트폰·게임 습관|생활 습관 조절의 어려움', '말하고 싶지 않아요|'] }] },
      { id: 'a_how', type: 'multi', min: 1, max: 4, etc: true, title: '어떻게 이겨 냈나요? (지금 노력 중이어도 좋아요)',
        groups: [{ name: '', items: ['계획을 세워 실천했어요|계획을 세워 실천하는 태도', '꾸준히 연습했어요|꾸준한 연습', '선생님·친구·가족에게 도움을 청했어요|적절한 도움 요청', '운동·음악 등으로 마음을 다스렸어요|건강한 감정 조절', '왜 어려운지 원인을 찾아봤어요|원인 분석', '작은 목표부터 세웠어요|작은 목표 달성', '긍정적으로 생각하려 했어요|긍정적인 사고', '포기하지 않고 다시 도전했어요|재도전하는 끈기', '일기·플래너에 기록했어요|기록을 통한 성찰'] }] },
      { id: 'a_res', type: 'single', title: '지금은 어떤가요?',
        groups: [{ name: '', items: ['이겨 냈어요|어려움을 극복함', '좋아지고 있어요|점차 나아지는 성장을 보임', '아직 노력 중이에요|꾸준히 노력하고 있음'] }] },
      { id: 'a_story', type: 'text', opt: true, title: '어려움을 이겨 내려고 노력한 이야기를 써 주세요. (쓰기 싫으면 비워도 돼요)',
        hint: '처음 상황 → 내가 한 노력 → 달라진 점',
        starters: ['처음에는 ', '그래서 나는 ', '지금은 ', '이 경험으로 '] }
    ] },

  { id: 's', title: '생활 습관·학습 태도', icon: '📒', desc: '7월 설문의 학습·생활 태도를 다시 확인해요.',
    qs: [
      { id: 's_habit', type: 'multi', min: 2, max: 6, title: '내가 잘 지키는 생활 습관은? (2~6개)',
        groups: [{ name: '', items: ['지각하지 않기|지각 없는 등교', '일찍 등교하기|이른 등교', '준비물 챙기기|수업 준비물 준비', '과제 기한 지키기|과제 기한 준수', '자리·사물함 정리|정리정돈', '1인 1역 꾸준히 하기|1인 1역 성실 수행', '학급 규칙 지키기|학급 규칙 준수', '바른 말 쓰기|바른 언어 사용', '플래너 쓰기|계획적인 생활', '스마트폰 사용 조절|스마트폰 사용 절제', '인사 잘하기|밝은 인사'] }] },
      { id: 's_study', type: 'multi', min: 2, max: 4, title: '수업 시간 나의 모습은? (2~4개)',
        groups: [{ name: '', items: ['끝까지 집중해요|높은 집중력', '궁금한 건 질문해요|적극적인 질문', '어려운 문제도 끝까지 풀어요|끈기 있는 문제 해결', '발표를 자주 해요|적극적인 발표', '필기를 잘 정리해요|체계적인 필기', '배운 것을 복습해요|꾸준한 복습', '새로운 것이 궁금해요|지적 호기심', '아이디어가 많아요|창의적인 아이디어', '글로 생각을 잘 정리해요|논리적인 글쓰기', '컴퓨터·기기를 잘 다뤄요|디지털 도구 활용', '토론을 좋아해요|토론 참여', '친구와 함께 배우는 게 좋아요|협력 학습'] }] },
      { id: 's_story', type: 'text', title: '가장 열심히 한 과목이나 수업 장면을 써 주세요.',
        hint: '과목 → 내가 노력한 방법 → 결과나 느낀 점',
        starters: ['가장 열심히 한 과목은 ', '나는 ', '그 결과 '] }
    ] },

  { id: 'g', title: '나의 성장', icon: '🚀', desc: '마지막이에요! 1년을 돌아봐요.',
    qs: [
      { id: 'g_grow', type: 'text', title: '7월 이후, 나에게 가장 달라진 점이나 성장한 점은?',
        hint: '예전의 나 → 지금의 나 → 왜 달라졌는지',
        starters: ['예전에는 ', '지금은 ', '그 이유는 '] },
      { id: 'g_next', type: 'text', title: '2학년이 되면 꼭 이루고 싶은 목표는?',
        hint: '목표 1개 + 그걸 위해 할 일',
        starters: ['2학년에는 ', '그러기 위해 '] },
      { id: 'g_wish', type: 'text', opt: true, title: '선생님이 꼭 알아 주었으면 하는 나의 모습이 있나요? (선택)',
        hint: '위에서 못 쓴 이야기, 자랑하고 싶은 일, 선생님께 하고 싶은 말',
        starters: ['선생님, ', '사실 나는 '] }
    ] }
];

/* ================== 아래는 고치지 않아도 됩니다 ================== */

const SHEET_NAME = '응답';
const DEFAULT_SETTINGS = { grade: 1, cls: 3, maxNum: 35, open: true };
const META = ['학번', '상태', '수정일시', '제출일시'];
const TAIL = ['교사_최종안', '교사_메모', 'hash', 'salt'];

function doGet() {
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('나를 소개해요 – 행발 종합 설문')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover');
}

/** 처음 한 번 실행하면 '응답' 시트를 만듭니다. (실행하지 않아도 첫 접속 때 자동 실행) */
function setup() { sheet_(); }

function questions_() {
  const out = [];
  SECTIONS.forEach(function (s) {
    s.qs.forEach(function (q) {
      out.push({ id: q.id, type: q.type, head: q.id + ' [' + s.title + '] ' + q.title.replace(/\s*\(.*?\)\s*$/, '') });
      if (q.etc) out.push({ id: q.id + '_etc', type: 'etc', head: q.id + '_etc [' + s.title + '] 기타(직접 쓰기)' });
    });
  });
  return out;
}

function head_() {
  return META.concat(questions_().map(function (q) { return q.head; })).concat(TAIL);
}

function sheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME);
  const head = head_();
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.getRange(1, 1, 1, head.length).setValues([head])
      .setFontWeight('bold').setBackground('#e8f0e6').setWrap(true);
    sh.setFrozenRows(1);
    sh.setFrozenColumns(1);
    sh.getRange('A:A').setNumberFormat('@');
    return sh;
  }
  const lastCol = Math.max(1, sh.getLastColumn());
  const cur = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
  const missing = head.filter(function (h) { return cur.indexOf(h) < 0; });
  if (missing.length) {
    sh.getRange(1, lastCol + 1, 1, missing.length).setValues([missing])
      .setFontWeight('bold').setBackground('#e8f0e6');
  }
  return sh;
}

function table_() {
  const sh = sheet_();
  const lastCol = sh.getLastColumn();
  const lastRow = sh.getLastRow();
  const head = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
  const idx = {};
  head.forEach(function (h, i) { idx[h] = i; });
  const rows = lastRow > 1 ? sh.getRange(2, 1, lastRow - 1, lastCol).getValues() : [];
  return { sh: sh, head: head, idx: idx, rows: rows };
}

function fmt_(v) {
  return v instanceof Date ? Utilities.formatDate(v, 'Asia/Seoul', 'MM/dd HH:mm') : String(v || '');
}

function rowToRecord_(t, r, forTeacher) {
  const ans = {};
  questions_().forEach(function (q) {
    const v = r[t.idx[q.head]];
    if (q.type === 'multi') ans[q.id] = v ? String(v).split(' / ').filter(String) : [];
    else ans[q.id] = String(v == null ? '' : v);
  });
  const rec = {
    sid: String(r[t.idx['학번']]),
    status: String(r[t.idx['상태']] || ''),
    updated: fmt_(r[t.idx['수정일시']]),
    submitted: fmt_(r[t.idx['제출일시']]),
    ans: ans
  };
  if (forTeacher) {
    rec.final = String(r[t.idx['교사_최종안']] || '');
    rec.memo = String(r[t.idx['교사_메모']] || '');
    rec.hasPw = !!r[t.idx['hash']];
  }
  return rec;
}

function findRow_(t, sid) {
  for (let i = 0; i < t.rows.length; i++) {
    if (String(t.rows[i][t.idx['학번']]) === sid) return i;
  }
  return -1;
}

/* ---------- 도우미 ---------- */
function settings_() {
  const raw = PropertiesService.getScriptProperties().getProperty('SETTINGS');
  return Object.assign({}, DEFAULT_SETTINGS, raw ? JSON.parse(raw) : {});
}

function config_() {
  return { sections: SECTIONS, limit: LIMIT_CHARS, settings: settings_() };
}

function hash_(pw, salt) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + '|' + pw, Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}

function checkSid_(sid) {
  sid = String(sid || '').trim();
  const s = settings_();
  const prefix = String(s.grade) + ('0' + s.cls).slice(-2);
  const m = /^(\d)(\d\d)(\d\d)$/.exec(sid);
  if (!m || sid.slice(0, 3) !== prefix) throw new Error('학번 5자리를 확인하세요. (예: ' + prefix + '07)');
  const num = Number(m[3]);
  if (num < 1 || num > s.maxNum) throw new Error('우리 반 번호가 아닙니다. 학번을 확인하세요.');
  return sid;
}

function checkPw_(pw) {
  pw = String(pw || '');
  if (!/^\d{4}$/.test(pw)) throw new Error('비밀번호는 숫자 4자리입니다.');
  return pw;
}

function tooMany_(key) {
  const n = Number(CacheService.getScriptCache().get(key) || 0);
  if (n >= 5) throw new Error('비밀번호를 5번 틀렸습니다. 10분 뒤에 다시 시도하세요.');
  return n;
}

function fail_(key, n) {
  CacheService.getScriptCache().put(key, String(n + 1), 600);
  throw new Error('비밀번호가 맞지 않습니다. (' + (n + 1) + '/5)');
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function clean_(s, max) {
  return String(s == null ? '' : s).replace(/\r/g, '').slice(0, max).replace(/^[=+\-@]/, "'$&");
}

function studentAuth_(sid, pw, allowCreate) {
  sid = checkSid_(sid);
  pw = checkPw_(pw);
  const key = 'sfail_' + sid;
  const n = tooMany_(key);
  const t = table_();
  const i = findRow_(t, sid);
  if (i >= 0 && t.rows[i][t.idx['hash']]) {
    const salt = String(t.rows[i][t.idx['salt']]);
    if (hash_(pw, salt) !== String(t.rows[i][t.idx['hash']])) fail_(key, n);
    return { t: t, i: i, sid: sid, created: false };
  }
  if (!allowCreate) throw new Error('먼저 로그인하세요.');
  const salt = Utilities.getUuid();
  const h = hash_(pw, salt);
  if (i < 0) {
    const row = t.head.map(function () { return ''; });
    row[t.idx['학번']] = sid;
    row[t.idx['상태']] = '작성중';
    row[t.idx['수정일시']] = new Date();
    row[t.idx['hash']] = h;
    row[t.idx['salt']] = salt;
    t.sh.appendRow(row);
    t.sh.getRange(t.sh.getLastRow(), 1).setNumberFormat('@').setValue(sid);
  } else {
    t.sh.getRange(i + 2, t.idx['hash'] + 1).setValue(h);
    t.sh.getRange(i + 2, t.idx['salt'] + 1).setValue(salt);
  }
  const t2 = table_();
  return { t: t2, i: findRow_(t2, sid), sid: sid, created: true };
}

/* ---------- 학생용 함수 ---------- */
function getConfig() { return config_(); }

function studentLogin(sid, pw) {
  return withLock_(function () {
    if (!settings_().open) throw new Error('지금은 설문 기간이 아닙니다. 선생님께 문의하세요.');
    const a = studentAuth_(sid, pw, true);
    return { record: rowToRecord_(a.t, a.t.rows[a.i], false), created: a.created };
  });
}

/** ans: { 문항id: 값 } (multi 는 배열). submit=true 이면 제출 처리 */
function studentSave(sid, pw, ans, submit) {
  return withLock_(function () {
    if (!settings_().open) throw new Error('지금은 설문 기간이 아닙니다. 선생님께 문의하세요.');
    const a = studentAuth_(sid, pw, false);
    const t = a.t;
    const r = t.rows[a.i].slice();
    const allowed = {};
    SECTIONS.forEach(function (s) {
      s.qs.forEach(function (q) {
        const set = {};
        (q.groups || []).forEach(function (g) { g.items.forEach(function (it) { set[it.split('|')[0]] = true; }); });
        allowed[q.id] = { q: q, set: set };
      });
    });
    questions_().forEach(function (qq) {
      if (!ans || !(qq.id in ans)) return;
      const v = ans[qq.id];
      let out = '';
      if (qq.type === 'multi') {
        const al = allowed[qq.id];
        out = (Array.isArray(v) ? v : []).map(String).filter(function (x) { return al.set[x]; })
          .slice(0, al.q.max).join(' / ');
      } else if (qq.type === 'single') {
        out = allowed[qq.id].set[String(v)] ? String(v) : '';
      } else if (qq.type === 'etc') {
        out = clean_(v, 100);
      } else {
        out = clean_(v, 1500);
      }
      r[t.idx[qq.head]] = out;
    });
    r[t.idx['수정일시']] = new Date();
    if (submit) {
      r[t.idx['상태']] = '제출';
      r[t.idx['제출일시']] = new Date();
    } else if (!r[t.idx['상태']]) {
      r[t.idx['상태']] = '작성중';
    }
    t.sh.getRange(a.i + 2, 1, 1, r.length).setValues([r]);
    t.sh.getRange(a.i + 2, 1).setNumberFormat('@').setValue(a.sid);
    return { record: rowToRecord_(t, r, false) };
  });
}

function studentChangePw(sid, pw, newPw) {
  return withLock_(function () {
    const a = studentAuth_(sid, pw, false);
    newPw = checkPw_(newPw);
    const salt = Utilities.getUuid();
    a.t.sh.getRange(a.i + 2, a.t.idx['hash'] + 1).setValue(hash_(newPw, salt));
    a.t.sh.getRange(a.i + 2, a.t.idx['salt'] + 1).setValue(salt);
    return true;
  });
}

/* ---------- 교사용 함수 ---------- */
function teacherAuth_(pin) {
  const props = PropertiesService.getScriptProperties();
  const n = tooMany_('tfail');
  const saved = props.getProperty('TEACHER_PIN');
  if (!saved) throw new Error('먼저 교사 비밀번호를 정해 주세요.');
  if (String(pin) !== saved) fail_('tfail', n);
}

function teacherLogin(pin) {
  pin = String(pin || '').trim();
  const props = PropertiesService.getScriptProperties();
  let firstRun = false;
  if (!props.getProperty('TEACHER_PIN')) {
    if (!/^\d{4,8}$/.test(pin)) throw new Error('처음 접속입니다. 앞으로 쓸 교사 비밀번호를 숫자 4~8자리로 입력하세요.');
    props.setProperty('TEACHER_PIN', pin);
    setup();
    firstRun = true;
  }
  teacherAuth_(pin);
  return { firstRun: firstRun, sheetUrl: SpreadsheetApp.getActiveSpreadsheet().getUrl() };
}

function teacherData(pin) {
  teacherAuth_(pin);
  const t = table_();
  const list = t.rows
    .filter(function (r) { return String(r[t.idx['학번']]); })
    .map(function (r) { return rowToRecord_(t, r, true); })
    .sort(function (a, b) { return a.sid < b.sid ? -1 : 1; });
  return { config: config_(), list: list, sheetUrl: SpreadsheetApp.getActiveSpreadsheet().getUrl() };
}

/** 교사 최종안·메모 저장 */
function teacherSaveFinal(pin, sid, finalText, memo) {
  teacherAuth_(pin);
  return withLock_(function () {
    const t = table_();
    const i = findRow_(t, String(sid));
    if (i < 0) throw new Error('해당 학번이 없습니다.');
    t.sh.getRange(i + 2, t.idx['교사_최종안'] + 1).setValue(clean_(finalText, 3000));
    t.sh.getRange(i + 2, t.idx['교사_메모'] + 1).setValue(clean_(memo, 3000));
    return true;
  });
}

function teacherSaveSettings(pin, s) {
  teacherAuth_(pin);
  const c = {
    grade: Math.min(6, Math.max(1, Math.round(Number(s.grade) || 1))),
    cls: Math.min(30, Math.max(1, Math.round(Number(s.cls) || 1))),
    maxNum: Math.min(60, Math.max(1, Math.round(Number(s.maxNum) || 35))),
    open: !!s.open
  };
  PropertiesService.getScriptProperties().setProperty('SETTINGS', JSON.stringify(c));
  return c;
}

function teacherChangePin(pin, newPin) {
  teacherAuth_(pin);
  newPin = String(newPin || '').trim();
  if (!/^\d{4,8}$/.test(newPin)) throw new Error('새 비밀번호는 숫자 4~8자리로 입력하세요.');
  PropertiesService.getScriptProperties().setProperty('TEACHER_PIN', newPin);
  return true;
}

/** 학생 비밀번호만 지움 (응답은 그대로). 학생이 다음 접속 때 새 비밀번호를 정함 */
function teacherResetPw(pin, sid) {
  teacherAuth_(pin);
  return withLock_(function () {
    const t = table_();
    const i = findRow_(t, String(sid));
    if (i < 0) throw new Error('해당 학번이 없습니다.');
    t.sh.getRange(i + 2, t.idx['hash'] + 1).setValue('');
    t.sh.getRange(i + 2, t.idx['salt'] + 1).setValue('');
    return true;
  });
}

/** 제출 취소(학생이 다시 고칠 수 있게 '작성중'으로) */
function teacherReopen(pin, sid) {
  teacherAuth_(pin);
  return withLock_(function () {
    const t = table_();
    const i = findRow_(t, String(sid));
    if (i < 0) throw new Error('해당 학번이 없습니다.');
    t.sh.getRange(i + 2, t.idx['상태'] + 1).setValue('작성중');
    return true;
  });
}
