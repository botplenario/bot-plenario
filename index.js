const express = require('express');
const axios = require('axios');

const app = express();
app.use(express.json());

const CONFIG = {
  GREENAPI_INSTANCE: process.env.GREENAPI_INSTANCE,
  GREENAPI_TOKEN: process.env.GREENAPI_TOKEN,
  PLENARIO_URL: process.env.PLENARIO_URL,
  PLENARIO_USUARIO: process.env.PLENARIO_USUARIO,
  PLENARIO_PASSWORD: process.env.PLENARIO_PASSWORD,
};

async function obtenerTokenPlenario() {
  const respuesta = await axios.post(
    `${CONFIG.PLENARIO_URL}/PlenarioServices.svc/json/Usuarios/Login`,
    {
      UserName: CONFIG.PLENARIO_USUARIO,
      Password: CONFIG.PLENARIO_PASSWORD,
      RegisterFormAutentification: true,
      TipoAutentificacion: 2,
    }
  );
  console.log('Respuesta login:', JSON.stringify(respuesta.data));
  return respuesta.data.content.Token.Token;
}

async function obtenerSaldoCtaCte(token, cuit) {
  const respuesta = await axios.get(
    `${CONFIG.PLENARIO_URL}/PlenarioServices.svc/json/Clientes/Get/SaldoCtaCte/${token}/${cuit}`
  );
  return respuesta.data;
}

async function obtenerClientePorCuit(token, cuit) {
  const respuesta = await axios.get(
    `${CONFIG.PLENARIO_URL}/PlenarioServices.svc/json/Clientes/Get/Perfil/${token}/${cuit}`
  );
  return respuesta.data;
}

async function enviarMensaje(chatId, mensaje) {
  await axios.post(
    `https://api.green-api.com/waInstance${CONFIG.GREENAPI_INSTANCE}/sendMessage/${CONFIG.GREENAPI_TOKEN}`,
    {
      chatId: chatId,
      message: mensaje,
    }
  );
}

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

    const cuit = texto.substring(3).trim();

    if (!cuit) {
      await enviarMensaje(chatId, '❌ Formato incorrecto. Usá: !cc27294129745 (el CUIT del cliente)');
      return;
    }

    console.log(`Buscando CUIT: ${cuit}`);
    await enviarMensaje(chatId, `🔍 Buscando cuenta corriente del CUIT ${cuit}...`);

    const token = await obtenerTokenPlenario();

    const cliente = await obtenerClientePorCuit(token, cuit);
    console.log('Datos cliente:', JSON.stringify(cliente));

    const saldo = await obtenerSaldoCtaCte(token, cuit);
    console.log('Datos saldo:', JSON.stringify(saldo));

    const nombreCliente = cliente && cliente.content && cliente.content.Nombre 
      ? cliente.content.Nombre 
      : 'Cliente';

    const saldoValor = saldo && saldo.content && saldo.content.Saldo !== undefined
      ? saldo.content.Saldo
      : 'No disponible';

    const mensaje =
      `📋 *Cuenta Corriente*\n` +
      `Cliente: ${nombreCliente}\n` +
      `CUIT: ${cuit}\n` +
      `Saldo: $${saldoValor}\n` +
      `Al: ${new Date().toLocaleDateString('es-AR')}`;

    await enviarMensaje(chatId, mensaje);

  } catch (error) {
    console.error('Error:', error.message);
    console.error('Error detalle:', error.response ? JSON.stringify(error.response.data) : 'sin detalle');
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`✅ Bot iniciado y escuchando en puerto ${PORT}`);
});