# 일정관리 웹앱 (인트라넷 연동)

인트라넷과 **같은 Firebase 프로젝트(`eeumdot`)의 로그인과 Firestore `events`를 직접 사용**합니다.
별도 API·API 키·게이트웨이는 없습니다. 변경은 `onSnapshot`으로 즉시 반영됩니다.

| 항목 | 동작 |
|---|---|
| 조회 | 업무 일정 전체 + 본인 개인 일정. 날짜 조건 없이 구독 후 화면에서 펼침(반복·여러 날 일정 누락 방지) |
| 쓰기 | 항상 `category: '개인'`, 본인 일정만. 업무·반복·`[메모]`/`[체크리스트]` 연결 일정은 읽기 전용 |
| 알림 | `remind`/`remindAt`을 인트라넷과 같은 공식으로 저장 → 인트라넷 서버 함수가 푸시 발송 |
| 오프라인 | Firestore 로컬 캐시로 조회, 쓰기는 연결 복구 시 자동 전송 |
| 폰트 | Pretendard (패키지 자체 포함) |

## 실행

```bash
npm install
cp .env.example .env.local   # 인트라넷에서 받은 웹앱 전용 설정값 입력
npm run dev                  # 운영 Firebase 에 연결됨 (주의)
```

### 로컬 에뮬레이터 (운영 데이터와 분리)

```bash
npm run emulators            # 터미널 1: auth 9099, firestore 8080 (규칙: firestore.dev.rules)
npm run seed                 # 터미널 2: 가칭 시험 데이터
npm run dev:emu              # 터미널 3: http://127.0.0.1:5173  (alice@example.test / test1234)
npm test                     # 로직 단위 테스트
```

`firestore.dev.rules` 의 `can()`/`isAdmin()` 은 인트라넷 설명으로 복원한 것이고, `events` 규칙만 원문입니다. 운영 규칙은 인트라넷 저장소의 `firestore.rules` 가 기준입니다.

## 배포 (Firebase Hosting 추가 사이트)

```bash
firebase hosting:sites:create <사이트이름>      # 한 번만. 인트라넷 기본 사이트는 건드리지 않음
# firebase.json 의 "site" 를 <사이트이름> 으로 변경
npm run build && firebase deploy --only hosting
```

## 배포 전 확인할 것

1. Firebase 콘솔 → 프로젝트 설정 → 내 앱 → **웹 앱 추가**로 받은 설정값을 `.env.local`(빌드 환경)에 입력
2. API 키에 HTTP 리퍼러 제한이 있으면 새 사이트 주소 추가 (콘솔 확인)
3. 승인된 도메인에 새 사이트 주소 추가 (Authentication → 설정)
4. 접속·작업 기록(`logAccess`/`logActivity`)은 형식이 확정되어 운영에서 기본 켜짐. 접속 기록의 사유 칸에 "일정관리 웹앱"으로 표시되는지 시험 계정 로그인 후 관리자 화면에서 확인
5. 시험용 직원 계정(관리자 아님)으로 운영 확인: 제목에 `[시험]`, 개인 일정만, 끝나면 삭제·계정 중지
6. 아이콘(PWA)은 아직 없음 — `public/` 에 추가 후 `manifest.webmanifest` 에 등록
