import { initializeApp } from 'firebase/app'
import { getAuth, connectAuthEmulator } from 'firebase/auth'
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, memoryLocalCache, connectFirestoreEmulator,
} from 'firebase/firestore'
import { getFunctions } from 'firebase/functions'

const env = import.meta.env
export const USE_EMULATOR = env.VITE_USE_EMULATOR === 'true'

const config = USE_EMULATOR
  ? { apiKey: 'demo-key', authDomain: 'localhost', projectId: 'demo-eeumdot', appId: 'demo-app' }
  : {
      apiKey: env.VITE_FIREBASE_API_KEY,
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: env.VITE_FIREBASE_PROJECT_ID,
      appId: env.VITE_FIREBASE_APP_ID,
    }

export const configMissing = ['apiKey', 'authDomain', 'projectId', 'appId'].filter((k) => !config[k])

export let auth, db, functions
if (!configMissing.length) {
  const app = initializeApp(config)
  auth = getAuth(app)
  // 운영: 로컬 캐시로 오프라인 조회·재전송. 에뮬레이터: 이전 실행 데이터가 남지 않도록 메모리 캐시
  db = initializeFirestore(app, {
    localCache: USE_EMULATOR ? memoryLocalCache() : persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  })
  functions = getFunctions(app, 'asia-northeast3')
  if (USE_EMULATOR) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
    connectFirestoreEmulator(db, '127.0.0.1', 8080)
  }
}
