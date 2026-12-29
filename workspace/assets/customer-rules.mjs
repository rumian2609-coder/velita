// Firestore access rules for customer demos. The Customers page shows these with
// the signed-in account's own ID, to be added to the live rules in the console.
export const customerRules=uid=>{
 if(!/^[\w-]{1,128}$/.test(uid))throw Error('Unexpected account ID')
 return `    // Velita customer demos
    function velitaStudio() {
      return request.auth != null && request.auth.uid == '${uid}';
    }
    function demoOpen(id) {
      return get(/databases/$(database)/documents/velitaDemos/$(id)).data.open == true;
    }
    match /velitaCustomers/{id} {
      allow read, write: if velitaStudio();
    }
    match /velitaLogins/{key} {
      allow get: if true;
      allow list, write: if velitaStudio();
    }
    match /velitaDemos/{id} {
      allow get: if resource.data.open == true;
      allow read, write: if velitaStudio();
      allow update: if resource.data.open == true
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['seen'])
        && request.resource.data.seen == request.time;
      match /site/page {
        allow get: if demoOpen(id);
        allow read, write: if velitaStudio();
      }
      match /notes/{note} {
        allow read, write: if velitaStudio();
        allow create: if demoOpen(id)
          && note.matches('^[A-Za-z0-9]{20}$')
          && request.resource.data.keys().hasOnly(['tag', 'text', 'at'])
          && request.resource.data.tag in ['Change', 'Like', 'Question']
          && request.resource.data.text is string
          && request.resource.data.text.size() > 0
          && request.resource.data.text.size() <= 600
          && request.resource.data.at == request.time;
        allow delete: if demoOpen(id);
      }
    }
`
}
