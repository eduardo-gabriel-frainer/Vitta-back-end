import 'dotenv/config';
import prisma from './lib/prisma.js';
import { verificarConexaoEmail } from './services/emailService.js';
import { startEmailWorker, stopEmailWorker } from './workers/emailWorker.js';

await prisma.$connect();

try {
  await verificarConexaoEmail();
  console.log('Conexão SMTP verificada. Worker de e-mails iniciado.');
  startEmailWorker();
} catch (error) {
  console.error('Não foi possível iniciar o worker de e-mails:', error);
  await prisma.$disconnect();
  process.exitCode = 1;
}

let encerrando = false;

async function shutdown(signal) {
  if (encerrando) return;
  encerrando = true;
  console.log(`Recebido ${signal}; encerrando o worker de e-mails.`);

  try {
    await stopEmailWorker();
    await prisma.$disconnect();
  } catch (error) {
    console.error('Erro ao encerrar o worker de e-mails:', error);
    process.exitCode = 1;
  }
}

process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));
