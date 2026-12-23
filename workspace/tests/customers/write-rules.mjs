// Puts the rules that the Customers page hands out into a full rules file, next to
// the workspace's own rule, the way they are pasted in the Firebase console.
import {writeFileSync} from 'node:fs'
import {customerRules} from '../../assets/customer-rules.mjs'
writeFileSync(new URL('firestore.rules',import.meta.url),`rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /velitaStaff/{uid} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
      match /attachments/{part} {
        allow read, write: if request.auth != null && request.auth.uid == uid;
      }
    }
${customerRules('studio-uid')}  }
}
`)
writeFileSync(new URL('firebase.json',import.meta.url),JSON.stringify({firestore:{rules:'firestore.rules'},emulators:{firestore:{host:'127.0.0.1',port:8080},ui:{enabled:false},singleProjectMode:true}}))
