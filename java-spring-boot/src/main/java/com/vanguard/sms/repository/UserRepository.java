package com.vanguard.sms.repository;

import com.vanguard.sms.entity.Role;
import com.vanguard.sms.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByUsernameIgnoreCase(String username);
    List<User> findByRole(Role role);
    List<User> findByDepartmentIdAndRole(Long departmentId, Role role);
}
