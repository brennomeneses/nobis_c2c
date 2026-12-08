import React from 'react';
import { CheckCircleOutlined } from '@ant-design/icons';
import { Tag } from 'antd';
import baseUrl from '../../assets/schemas/baseUrl';
import { hasUnlimitedServices, ServicePolicyResponse } from '../../../services/servicePolicy';

const App: React.FC<{ userData: ServicePolicyResponse | null }> = ({ userData }) => {
  if (!userData) return null;
  return <div className="destaque">
    <div className="destaqueImg">
      <img className="iconPesquisa" alt="Foto do prestador" src={userData.user.avatar ? `${baseUrl}/uploads/${userData.user.avatar}` : undefined} />
    </div>
    <div className="destaquePrestador">
      <h2>{userData.user.fullName}</h2><br />
      <h3>{userData.user.role}</h3>
      {hasUnlimitedServices(userData) ? <Tag icon={<CheckCircleOutlined />} style={{
        color: '#4C3779', background: '#F0EAFF', borderColor: '#D9CDEF', borderRadius: 16,
        padding: '4px 12px', marginTop: 8, whiteSpace: 'normal', maxWidth: '100%',
      }}>Serviços ilimitados</Tag> : <p style={{ color: '#4C3779', fontWeight: 500 }}>Prestação de serviços</p>}
    </div>
  </div>;
};

export default App;
