import { Router } from 'express';
import argon2 from 'argon2';
import prisma from '../../lib/prisma.js';
import { criarTokenAcesso } from '../../lib/criarTokenAcesso.js';
import autenticar from '../../middlewares/autenticar.js';

const router = Router();

router.post('/', autenticar, async (req, res) => {
  const { senha_atual, nova_senha } = req.body || {};
  if (
    typeof senha_atual !== 'string' ||
    !senha_atual ||
    typeof nova_senha !== 'string' ||
    nova_senha.length < 8
  ) {
    return res.status(400).json({
      erro: 'Informe a senha temporária e uma nova senha com pelo menos 8 caracteres',
    });
  }

  const usuario = await prisma.usuarios.findUnique({
    where: { id: req.usuario.id },
    select: {
      id: true,
      nome: true,
      email: true,
      tipo: true,
      senha_hash: true,
      senha_troca_obrigatoria: true,
    },
  });

  if (!usuario || !usuario.senha_troca_obrigatoria) {
    return res.status(403).json({ erro: 'Não há troca de senha pendente' });
  }
  if (!(await argon2.verify(usuario.senha_hash, senha_atual))) {
    return res.status(401).json({ erro: 'Senha temporária inválida' });
  }
  if (senha_atual === nova_senha) {
    return res.status(400).json({
      erro: 'A nova senha deve ser diferente da senha temporária',
    });
  }

  const senhaHash = await argon2.hash(nova_senha);
  const atualizacao = await prisma.usuarios.updateMany({
    where: { id: usuario.id, senha_troca_obrigatoria: true },
    data: {
      senha_hash: senhaHash,
      senha_troca_obrigatoria: false,
    },
  });
  if (atualizacao.count !== 1) {
    return res.status(409).json({
      erro: 'A senha já foi atualizada. Entre novamente com sua nova senha.',
    });
  }

  const usuarioAtualizado = {
    ...usuario,
    senha_troca_obrigatoria: false,
  };
  const token = await criarTokenAcesso(usuarioAtualizado);

  return res.json({
    token,
    usuario: {
      id: usuario.id,
      nome: usuario.nome,
      email: usuario.email,
      tipo: usuario.tipo,
      senha_troca_obrigatoria: false,
    },
  });
});

export default router;
