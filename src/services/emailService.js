import nodemailer from 'nodemailer';

let transporter;

function obterTransporter() {
  const { EMAIL_HOST, EMAIL_USER, EMAIL_PASS } = process.env;
  const port = Number(process.env.EMAIL_PORT || 587);

  if (!EMAIL_HOST || !EMAIL_USER || !EMAIL_PASS) {
    throw new Error('Configure EMAIL_HOST, EMAIL_USER e EMAIL_PASS para enviar e-mails.');
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('EMAIL_PORT deve ser um número entre 1 e 65535.');
  }

  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: EMAIL_HOST,
      port,
      secure: port === 465 || process.env.EMAIL_SECURE === 'true',
      requireTLS: port !== 465,
      auth: {
        user: EMAIL_USER,
        pass: EMAIL_PASS,
      },
    });
  }

  return transporter;
}

export async function verificarConexaoEmail() {
  await obterTransporter().verify();
}

function escaparHtml(valor) {
  return String(valor).replace(/[&<>"']/g, (caractere) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[caractere]);
}

export async function enviarEmailConsulta(destinatario, dadosConsulta) {
  const { medico, especialidade, data, horario } = dadosConsulta;

  const mailOptions = {
    from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
    to: destinatario,
    subject: 'Confirmação de Consulta - Vitta',
    html: `
      <div style="font-family: Arial, sans-serif; color: #333; padding: 20px; border: 1px solid #ddd; border-radius: 8px;">
        <h2 style="color: #2b6cb0;">Consulta Agendada com Sucesso!</h2>
        <p>Olá! Seguem abaixo os dados do seu agendamento:</p>
        <ul style="list-style-type: none; padding: 0;">
          <li>📌 <strong>Especialidade:</strong> ${escaparHtml(especialidade)}</li>
          <li>👨‍⚕️ <strong>Profissional:</strong> ${escaparHtml(medico)}</li>
          <li>📅 <strong>Data:</strong> ${escaparHtml(data)}</li>
          <li>⏰ <strong>Horário:</strong> ${escaparHtml(horario)}</li>
        </ul>
        <p style="margin-top: 20px; font-size: 0.9em; color: #666;">Agradecemos por utilizar o sistema Vitta.</p>
      </div>
    `,
  };

  const resultado = await obterTransporter().sendMail(mailOptions);
  console.log(`E-mail de confirmação enviado: ${resultado.messageId}`);
}

export async function enviarEmailRecuperacaoSenha(destinatario, dados) {
  const { nome, link } = dados;
  const linkSeguro = new URL(link);
  if (!['http:', 'https:'].includes(linkSeguro.protocol)) {
    throw new Error('O link de redefinição de senha é inválido.');
  }

  const mailOptions = {
    from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
    to: destinatario,
    subject: 'Redefinição de senha - Vitta Saúde',
    text: `Olá, ${nome}.\n\nRecebemos uma solicitação para redefinir sua senha. Acesse este link para escolher uma nova senha (válido por 30 minutos):\n${linkSeguro.href}\n\nSe você não solicitou a redefinição, ignore este e-mail.`,
    html: `
      <div style="font-family: Arial, sans-serif; color: #193F39; padding: 24px; border: 1px solid #DFE9E5; border-radius: 16px;">
        <h2>Redefinição de senha</h2>
        <p>Olá, ${escaparHtml(nome)}.</p>
        <p>Recebemos uma solicitação para redefinir sua senha. Use o botão abaixo para escolher uma nova senha. O link é válido por 30 minutos.</p>
        <p style="margin: 24px 0;">
          <a href="${escaparHtml(linkSeguro.href)}" style="background: #28796D; color: #fff; padding: 12px 20px; border-radius: 10px; text-decoration: none;">Redefinir senha</a>
        </p>
        <p>Se você não solicitou a redefinição, ignore este e-mail.</p>
      </div>
    `,
  };

  const resultado = await obterTransporter().sendMail(mailOptions);
  console.log(`E-mail de redefinição enviado: ${resultado.messageId}`);
}

export async function enviarEmailFila(destinatario, dados) {
  if (dados?.tipo === 'recuperacao_senha') {
    return enviarEmailRecuperacaoSenha(destinatario, dados);
  }

  return enviarEmailConsulta(destinatario, dados);
}