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