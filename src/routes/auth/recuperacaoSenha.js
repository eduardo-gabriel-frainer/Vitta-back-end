import { createHash, randomBytes } from 'node:crypto';
import { Router } from 'express';
import argon2 from 'argon2';
import prisma from '../../lib/prisma.js';
import { enfileirarEmail } from '../../queues/emailQueue.js';
import { emailValido } from '../../validacao/validacoes.js';

const router = Router();
const validadeTokenMs = 30 * 60 * 1000;
const intervaloSolicitacaoMs = 60 * 1000;

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

function obterUrlFrontend() {
  const valor = process.env.FRONTEND_URL?.trim();
  if (!valor) {
    throw new Error('Configure FRONTEND_URL para habilitar a recuperação de senha.');
  }

  const url = new URL(valor);
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password
  ) {
    throw new Error('FRONTEND_URL deve ser uma URL HTTP ou HTTPS válida.');
  }

  url.pathname = `${url.pathname.replace(/\/+$/, '')}/redefinir-senha`;
  url.search = '';
  url.hash = '';
  return url;
}

router.post('/esqueci-senha', async (req, res) => {
  const email =
    typeof req.body?.email === 'string'
      ? req.body.email.trim().toLowerCase()
      : '';
  if (!emailValido(email)) {
    return res.status(400).json({ erro: 'Informe um e-mail válido' });
  }

  const urlRedefinicao = obterUrlFrontend();
  const usuario = await prisma.usuarios.findUnique({
    where: { email },
    select: { id: true, nome: true, email: true },
  });

  if (usuario) {
    const agora = new Date();
    const solicitacaoRecente =
      await prisma.tokens_redefinicao_senha.findFirst({
        where: {
          usuario_id: usuario.id,
          usado_em: null,
          expira_em: { gt: agora },
          criado_em: { gt: new Date(agora.getTime() - intervaloSolicitacaoMs) },
        },
        select: { id: true },
      });

    if (!solicitacaoRecente) {
      const token = randomBytes(32).toString('base64url');
      const tokenHash = hashToken(token);
      urlRedefinicao.searchParams.set('token', token);

      await prisma.$transaction(async (tx) => {
        await tx.tokens_redefinicao_senha.updateMany({
          where: { usuario_id: usuario.id, usado_em: null },
          data: { usado_em: agora },
        });
        await tx.tokens_redefinicao_senha.create({
          data: {
            usuario_id: usuario.id,
            token_hash: tokenHash,
            expira_em: new Date(agora.getTime() + validadeTokenMs),
          },
        });
        await enfileirarEmail(
          usuario.email,
          {
            tipo: 'recuperacao_senha',
            nome: usuario.nome,
            link: urlRedefinicao.href,
          },
          tx,
        );
      });
    }
  }

  res.set('Cache-Control', 'no-store');
  return res.json({
    mensagem:
      'Se o e-mail estiver cadastrado, você receberá instruções para redefinir sua senha.',
  });
});

router.post('/redefinir-senha', async (req, res) => {
  const { token, nova_senha } = req.body || {};
  if (
    typeof token !== 'string' ||
    !/^[A-Za-z0-9_-]{43}$/.test(token) ||
    typeof nova_senha !== 'string' ||
    nova_senha.length < 8 ||
    nova_senha.length > 128
  ) {
    return res.status(400).json({
      erro: 'O link é inválido ou expirou. Solicite uma nova redefinição.',
    });
  }

  const tokenHash = hashToken(token);
  const agora = new Date();
  const registro = await prisma.tokens_redefinicao_senha.findUnique({
    where: { token_hash: tokenHash },
    select: {
      id: true,
      usuario_id: true,
      expira_em: true,
      usado_em: true,
    },
  });
  if (!registro || registro.usado_em || registro.expira_em <= agora) {
    return res.status(400).json({
      erro: 'O link é inválido ou expirou. Solicite uma nova redefinição.',
    });
  }

  const senhaHash = await argon2.hash(nova_senha);
  const resultado = await prisma.$transaction(async (tx) => {
    const consumido = await tx.tokens_redefinicao_senha.updateMany({
      where: {
        id: registro.id,
        usado_em: null,
        expira_em: { gt: agora },
      },
      data: { usado_em: agora },
    });
    if (consumido.count !== 1) return false;

    await tx.usuarios.update({
      where: { id: registro.usuario_id },
      data: {
        senha_hash: senhaHash,
        senha_troca_obrigatoria: false,
      },
    });
    await tx.tokens_redefinicao_senha.updateMany({
      where: {
        usuario_id: registro.usuario_id,
        id: { not: registro.id },
        usado_em: null,
      },
      data: { usado_em: agora },
    });

    return true;
  });

  if (!resultado) {
    return res.status(400).json({
      erro: 'O link é inválido ou expirou. Solicite uma nova redefinição.',
    });
  }

  res.set('Cache-Control', 'no-store');
  return res.json({ mensagem: 'Senha redefinida com sucesso. Faça login.' });
});

export default router;
