import React from 'react';
import { Divider, Button, Alert, Tag } from 'antd';
import { Link } from 'react-router-dom';
import { statusLabel } from '../../../chat/serviceChat';

interface AppProps {
  nome: string; foto: string; msg: string; uuid: string; date: string;
  rating?: string | number | null; serviceUUID?: string; status?: string | null;
}
const formatName = (nome: string) => {
  const parts = nome.split(' ');
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1]}` : nome;
};
const App: React.FC<AppProps> = ({ nome, foto, msg, uuid, rating, serviceUUID, status, date }) => (
  <Link to={`/chat/${uuid}`} className="linkContainer">
    <div className="chatCard">
      <div className="chatCardContent">
        <div className="chatCardImg"><img src={foto || undefined} className="iconPesquisa" alt="Foto do prestador" /></div>
        <div className="chatCardPrestador"><h2>{formatName(nome)}</h2><h3>{msg}</h3></div>
      </div>
      <div className="chatCardStatus">
        {status === 'completed' && Number(rating || 0) === 0 && serviceUUID ? (
          <Button className="evaluateButton" onClick={(event) => {
            event.preventDefault(); event.stopPropagation(); window.location.href = `/avaliar-servico/${serviceUUID}`;
          }}>Avaliar Serviço</Button>
        ) : status === 'completed' ? (
          <Alert message="Serviço Finalizado e Avaliado" type="success" showIcon />
        ) : <Tag color={status === 'pending' ? 'purple' : undefined}>{statusLabel(status)}</Tag>}
        <p className="statusText">{date ? `Última mensagem enviada: ${date}` : 'Conversa iniciada'}</p>
      </div>
    </div>
    <Divider />
  </Link>
);
export default App;
