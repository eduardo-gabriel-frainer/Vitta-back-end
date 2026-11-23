import { SignJWT } from 'jose';
import { chaveJwt } from './jwt.js';

export function criarTokenAcesso(usuario) {
  return new SignJWT({
    email: usuario.email,
    tipo: usuario.tipo,
    troca_senha_obrigatoria: usuario.senha_troca_obrigatoria,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(String(usuario.id))
    .setIssuedAt()
    .setExpirationTime('1h')
    .sign(chaveJwt());
}
