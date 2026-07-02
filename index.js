const express = require('express');
const axios = require('axios');

const app = express();
app.use(express.json());

// =============================================
// CONFIGURACIÓN - Lee desde variables de entorno
// =============================================
const CONFIG = {
  GREENAPI_INSTANCE: process.env.GREENAPI_INSTANCE,
  GREENAPI_TOKEN: process.env.GREENAPI_TOKEN,
  PLENARIO_URL: process.env.PLENARIO_URL,
  PLENARIO_USUARIO: process.env.PLENARIO_USUARIO,
  PLENARIO_PASSWORD: process.env.PLENARIO_PASSWORD,
};

// =============================================
// FUNCIÓN: Obtener token de Plenario
// =============================================
async function obtenerTokenPlenario() {
  const respuesta = await axios.post(
    `${CONFIG.PLENARIO_URL}/PlenarioServices.svc/json/Usuarios/Login`,
    {
      Usuario: CONFIG.PLENARIO_USUARIO,
      Password: CONFIG.PLENARIO_PASSWORD,
    }
  );
  return respuesta.data.Token;
}

// =============================================
// FUNCIÓN: Buscar cliente por ID y obtener CUIT
// =============================================
async function obtenerCuitPorId(token, idCliente) {
  const respuesta = await axios.get(
    `${CONFIG.PLENARIO_URL}/PlenarioServices.svc/json/Clientes/Get/${token}/${idCliente}`
  );
  return respuesta.data.CUIT;
}

// =============================================
// FUNCIÓN: Obtener saldo de cuenta corriente
// =============================================
async function obtenerSaldoCtaCte(token, cuit) {
  const respuesta = await axios.get(
    `${CONFIG.PLENARIO_URL}/PlenarioServices.svc/json/Clientes/Get/SaldoCtaCte/${token}/${cuit}`
  );
  return respuesta.data;
}

// =============================================
// FUNCIÓN: Enviar mensaje a WhatsApp
// =============================================
async function enviarMensaje(chatId, mensaje) {
  await axios.post(
    `https://api.green-api.com/waInstance${CONFIG.GREENAPI_INSTANCE}/sendMessage/${CONFIG.GREENAPI_TOKEN}`,
    {
      chatId: chatId,
      message: mensaje,
    }
  );
}

// =============================================
// WEBHOOK: Recibe mensajes de Green API
// =============================================
app.post('/webhook', async (req, res) => {
  res.sendStatus(200);

  try {
    const body = req.body;

    if (!body || body.typeWebhook !== 'incomingMessageReceived') return;
    if (!body.messageData || body.messageData.typeMessage !== 'textMessage') return;

    const texto = body.messageData.textMessageData.textMessage.trim();
    const chatId = body.senderData.chatId;

    console.log(`Mensaje recibido: "${texto}" de ${chatId}`);

    if (!texto.toLowerCase().startsWith('!cc')) return;

    const idCliente = texto.substring(3).trim();

    if (!idCliente || isNaN(idCliente)) {
      await enviarMensaje(chatId, '❌ Formato incorrecto. Usá: !cc1234 (donde 1234 es el ID del cliente)');
      return;
    }

    console.log(`Buscando cliente ID: ${idCliente}`);
    await enviarMensaje(chatId, `🔍 Buscando cuenta corriente del cliente #${idCliente}...`);

    const token = await obtenerTokenPlenario();
    const cuit = await obtenerCuitPorId(token, idCliente);

    if (!cuit) {
      await enviarMensaje(chatId, `❌ No se encontró el cliente con ID #${idCliente}`);
      return;
    }

    const saldo = await obtenerSaldoCtaCte(token, cuit);

    const mensaje =
      `📋 *Cuenta Corriente #${idCliente}*\n` +
      `CUIT: ${cuit}\n` +
      `Saldo: $${saldo.Saldo}\n` +
      `Al: ${new Date().toLocaleDateString('es-AR')}`;

    await enviarMensaje(chatId, mensaje);

  } catch (error) {
    console.error('Error:', error.message);
  }
});

// =============================================
// INICIAR EL SERVIDOR
// =============================================
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`✅ Bot iniciado y escuchando en puerto ${PORT}`);
});