import { Router } from 'express';
import { randomInt } from 'node:crypto';
import argon2 from 'argon2';
import prisma from '../lib/prisma.js';
import autenticar from '../middlewares/autenticar.js';
import autorizarAdmin from '../middlewares/autorizarAdmin.js';
import {
  dataAtualUtc,
  dataIsoValida,
  emailValido,
  nomeValido,
  textosOpcionaisValidos,
  normalizarTextoOpcional,
} from '../validacao/validacoes.js';

const router = Router();
const caracteresSenhaTemporaria =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

function gerarSenhaTemporaria() {
  return Array.from({ length: 8 }, () =>
    caracteresSenhaTemporaria[randomInt(caracteresSenhaTemporaria.length)],
  ).join('');
}

router.use(autenticar, autorizarAdmin);

router.get('/', async (req, res) => {
  const pacientes = await prisma.usuarios.findMany({
    where: {
      OR: [
        { tipo: { in: ['cliente', 'paciente'] } },
        { consultas_como_paciente: { some: {} } },
      ],
    },
    select: {
      id: true,
      nome: true,
      email: true,
      telefone: true,
    },
    orderBy: { nome: 'asc' },
  });

  res.json(pacientes);
});

router.post('/', async (req, res) => {
  const { nome, email, telefone, data_nascimento } = req.body || {};
  const nomeNormalizado = nomeValido(nome);
  const emailNormalizado =
    typeof email === 'string' ? email.trim().toLowerCase() : '';
  const dataNascimento = dataIsoValida(data_nascimento);

  if (
    !nomeNormalizado ||
    !emailValido(emailNormalizado) ||
    !textosOpcionaisValidos(telefone) ||
    (telefone != null && telefone.trim().length > 20) ||
    !dataNascimento
  ) {
    return res.status(400).json({
      erro: 'Informe nome, e-mail, data de nascimento e um telefone válido',
    });
  }

  const senhaTemporaria = gerarSenhaTemporaria();
  const senhaHash = await argon2.hash(senhaTemporaria);

  try {
    const paciente = await prisma.usuarios.create({
      data: {
        nome: nomeNormalizado,
        email: emailNormalizado,
        telefone: normalizarTextoOpcional(telefone),
        senha_hash: senhaHash,
        tipo: 'cliente',
        data_nascimento: dataNascimento,
        criado_em: dataAtualUtc(),
        senha_troca_obrigatoria: true,
      },
      select: {
        id: true,
        nome: true,
        email: true,
        telefone: true,
        tipo: true,
        data_nascimento: true,
      },
    });

    res.set('Cache-Control', 'no-store');
    return res.status(201).json({
      paciente,
      senha_temporaria: senhaTemporaria,
    });
  } catch (error) {
    if (error?.code === 'P2002') {
      return res.status(409).json({ erro: 'E-mail já cadastrado' });
    }

    throw error;
  }
});

export default router;
