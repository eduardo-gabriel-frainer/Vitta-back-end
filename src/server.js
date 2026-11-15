import 'dotenv/config';
import app from './app.js';
import prisma from './lib/prisma.js';

await prisma.$connect();

const port = process.env.PORT || 3000;
const server = app.listen(port, () => console.log(`Servidor rodando na porta ${port}`));

let encerrando = false;

async function shutdown(signal) {
  if (encerrando) return;
  encerrando = true;
  console.log(`Recebido ${signal}; encerrando o servidor.`);
  server.close(async () => {
    try {
      await prisma.$disconnect();
    } catch (error) {
      console.error('Erro ao encerrar a conexão com o banco:', error);
      process.exitCode = 1;
    }
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
