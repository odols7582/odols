# 일정관리 웹앱 (개인용, 사용자 2명)

대표님과 인트라넷과 무관한 한 사람이 함께 쓰는 일정관리 앱입니다. **인트라넷과 계정·데이터가 완전히 분리**되어 있습니다.

| 구분 | 설명 |
|---|---|
| 인트라넷 일정 | 인트라넷이 본인(대표님)이 등록한 일정의 **읽기 전용 사본**만 이 앱의 `intranet` 컬렉션에 보냅니다. 앱에서는 표시만 합니다(수정·삭제 불가). |
| 우리 일정 | 두 사람이 함께 만들고 수정하는 일정(`events`). 인트라넷에는 올라가지 않습니다. 반복(매주·매월·매년)·종일·여러 날 지원. |
| 계정 | 이 앱 전용 Firebase 프로젝트의 이메일/비밀번호 계정 2개. 인트라넷 계정과 무관합니다. |
| 접근 제어 | `members/{uid}` 에 등록된 계정만 읽고 쓸 수 있습니다(등록은 콘솔에서만 가능). 미등록 계정은 로그인해도 데이터에 접근할 수 없습니다. |
| 동기화 | Firestore 실시간 구독. 인트라넷 사본이 갱신되면 새로고침 없이 반영됩니다. 오프라인 캐시 지원. |
| 폰트 | Pretendard (패키지 자체 포함) |

현재 알림(푸시)은 없습니다. 필요하면 FCM으로 추가할 수 있습니다. 비밀번호는 앱 안에서 직접 바꿀 수 있습니다(현재 비밀번호로 다시 인증).

## 인트라넷 → 앱 사본 규격 (`intranet/{인트라넷 일정 id}`)

인트라넷 서버가 Admin 권한으로 씁니다(클라이언트 쓰기는 규칙으로 차단). 문서 ID는 인트라넷 일정 ID와 같게 하여, 수정은 덮어쓰기, 삭제는 문서 삭제로 반영합니다.

| 필드 | 타입 | 비고 |
|---|---|---|
| title | string | 제목 |
| category | string | `'업무'` / `'개인'` (표시용) |
| date / endDate | string | `YYYY-MM-DD`, endDate 는 마지막 날 포함 |
| allDay | boolean | |
| time / endTime | string | `HH:mm`, 종일이면 `''` |
| location | string | |
| repeat / repeatUntil | string | `''`/`week`/`month`/`year`, `YYYY-MM-DD` 또는 `''` |
| syncedAt | timestamp | 사본 갱신 시각 |

보내지 않는 것: 메모, 거래처(merchantId/Name), 알림 설정, 소유자 정보.

## 실행

```bash
npm install
cp .env.example .env.local   # 이 앱 전용 Firebase 프로젝트의 웹 앱 설정값 입력
npm run dev
```

### 로컬 에뮬레이터

```bash
npm run emulators            # 터미널 1: auth 9099, firestore 8080 (규칙: firestore.rules)
npm run seed                 # 터미널 2: 가칭 시험 데이터
npm run dev:emu              # 터미널 3: http://127.0.0.1:5173  (alice@example.test / test1234)
npm test                     # 로직 단위 테스트
npm run test:rules           # 보안 규칙 시험 (에뮬레이터 필요)
```

## 새 Firebase 프로젝트 준비와 배포

순서가 중요합니다. 특히 **데이터베이스를 먼저 만들고 규칙을 배포**해야 합니다. 규칙 배포가 먼저면 Firestore가 자동으로 미국(nam5)에 만들어지고, 위치는 나중에 바꿀 수 없습니다.

1. **프로젝트 생성**: `firebase projects:create <프로젝트ID> --display-name "Schedule"` (표시 이름은 영문. 한글은 오류가 납니다). 인트라넷·가계부 프로젝트와 분리합니다.
2. **Firestore 먼저 생성**: `firebase firestore:databases:create "(default)" --location asia-northeast3 --project <프로젝트ID>`
3. **Authentication**: 이메일/비밀번호 로그인을 켭니다. 콘솔 → Authentication → 설정 → 사용자 작업에서 **가입 허용을 끕니다**(CLI로는 불가).
4. **사용자 2명 생성**: 실제 메일이 있으면 비밀번호 없이 만들고 재설정 메일로 각자 정하게 합니다. 메일이 가지 않는 주소를 아이디로 쓴 경우에는 초기 비밀번호를 전달하고, 첫 로그인 후 앱의 **「비밀번호 변경」** 으로 각자 바꾸게 합니다(이 경우 비밀번호를 잊으면 콘솔에서만 재설정할 수 있습니다).
5. **허용 목록**: Firestore에 `members/{사용자 uid}` 문서를 2개 만들고 필드 `name`(표시 이름)을 넣습니다. **이 문서가 없는 계정은 사용할 수 없습니다.**
6. **웹 앱 설정**: `firebase apps:create web "Schedule Web" --project <프로젝트ID>` → `firebase apps:sdkconfig web <앱ID> --project <프로젝트ID>` 의 값을 `.env.local` 에 입력합니다.
7. **프로젝트 ID**: `.firebaserc` 의 자리표시자를 프로젝트 ID로 **로컬에서만** 바꿉니다. 이 저장소는 공개이므로 변경분을 커밋하지 않습니다(`git update-index --skip-worktree .firebaserc` 로 실수 커밋을 막을 수 있습니다).
8. **배포**: `npm run build && firebase deploy --only firestore:rules,hosting --project <프로젝트ID>`
9. 인트라넷 쪽 사본 전송 함수를 연결합니다(위 규격).

`.firebaserc` 의 기본값은 의도적으로 자리표시자입니다. 다른 프로젝트(인트라넷 등)에 잘못 배포되지 않게 하려는 것입니다.

## 아직 없는 것

- PWA 아이콘 (`public/` 에 추가 후 `manifest.webmanifest` 에 등록)
- 일정 알림(푸시)
