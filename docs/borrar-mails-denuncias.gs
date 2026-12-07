// Borra solos los mails de denuncias a los 90 días. Se pega en https://script.google.com con la cuenta de
// Gmail que recibe los avisos (los pasos están en docs/moderacion.md). No corre en el backend.
//
// Gmail vacía la papelera a los 30 días: se mandan ahí a los 59 para no pasar de 90 en total.

var ASUNTO = '[Melodika] Denuncia'; // el mismo de moderacion/services/denunciaService.js
var DIAS_EN_LA_CASILLA = 59;
var MAXIMO_POR_VEZ = 200; // conversaciones por día; si hay más, siguen al día siguiente

// Ejecutar UNA vez a mano: deja programado el borrado diario
function activar() {
  ScriptApp.getProjectTriggers().forEach(function (reloj) { ScriptApp.deleteTrigger(reloj); });
  ScriptApp.newTrigger('borrarMailsDeDenuncias').timeBased().everyDays(1).atHour(4).create();
  borrarMailsDeDenuncias();
}

function borrarMailsDeDenuncias() {
  var limite = Date.now() - DIAS_EN_LA_CASILLA * 24 * 60 * 60 * 1000;
  var busqueda = 'subject:"' + ASUNTO + '" older_than:' + DIAS_EN_LA_CASILLA + 'd';
  var borrados = 0;

  // Se revisa mail por mail: Gmail junta en una misma conversación avisos viejos y nuevos
  GmailApp.search(busqueda, 0, MAXIMO_POR_VEZ).forEach(function (conversacion) {
    conversacion.getMessages().forEach(function (mail) {
      var esDenuncia = mail.getSubject().indexOf(ASUNTO) !== -1;
      if (esDenuncia && mail.getDate().getTime() <= limite && !mail.isInTrash()) {
        mail.moveToTrash();
        borrados++;
      }
    });
  });

  console.log('Mails de denuncias mandados a la papelera: ' + borrados);
}
